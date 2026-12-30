mod capture;
mod dsp;
use capture::{message, Device, Stream};
use dsp::{Analyzer, Features};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::{Arc, Condvar, Mutex},
    thread,
    time::{Duration, Instant},
};
use tauri::{State, WebviewWindow};

#[derive(Clone, Debug, PartialEq, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    enabled: bool,
    mode: String,
    device: String,
    sensitivity: u32,
    smoothing: bool,
    attack: u32,
    release: u32,
    rate: u32,
    resolution: usize,
}
impl Default for Settings {
    fn default() -> Self {
        Self {
            enabled: false,
            mode: "system".into(),
            device: String::new(),
            sensitivity: 50,
            smoothing: true,
            attack: 25,
            release: 250,
            rate: 30,
            resolution: 32,
        }
    }
}
impl Settings {
    fn valid(&self) -> bool {
        matches!(self.mode.as_str(), "system" | "player")
            && self.device.len() <= 1024
            && self.sensitivity <= 100
            && (1..=250).contains(&self.attack)
            && (20..=2000).contains(&self.release)
            && (5..=60).contains(&self.rate)
            && matches!(self.resolution, 32 | 64)
    }
}
#[derive(Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    status: &'static str,
    device: Option<Device>,
    mode: String,
    timestamp_ms: u64,
    sample_rate: u32,
    discontinuities: u64,
    packet_ms: f32,
    analysis_ms: f32,
    updates_hz: f32,
    consumers: usize,
    error: Option<String>,
    #[serde(flatten)]
    features: Features,
}
#[derive(Default)]
struct Control {
    settings: Settings,
    leases: HashMap<String, Instant>,
    exit: bool,
}
impl Control {
    fn active(&mut self, now: Instant) -> bool {
        self.leases.retain(|_, until| *until > now);
        self.settings.enabled
            && self.settings.mode == "system"
            && !self.leases.is_empty()
            && !self.exit
    }
    fn lease(&mut self, id: String, now: Instant) {
        self.leases.insert(id, now + Duration::from_secs(3));
    }
}
#[derive(Default)]
struct Shared {
    control: Mutex<Control>,
    changed: Condvar,
    latest: Mutex<Snapshot>,
}
pub struct Audio {
    shared: Arc<Shared>,
    worker: Mutex<Option<thread::JoinHandle<()>>>,
}
impl Audio {
    pub fn start() -> std::io::Result<Self> {
        let shared = Arc::new(Shared::default());
        let state = shared.clone();
        let worker = thread::Builder::new()
            .name("audio-analysis".into())
            .spawn(move || run(state))?;
        Ok(Self {
            shared,
            worker: Mutex::new(Some(worker)),
        })
    }
    pub fn stop(&self) {
        self.shared.control.lock().unwrap().exit = true;
        self.shared.changed.notify_one();
        if let Some(worker) = self.worker.lock().unwrap().take() {
            let _ = worker.join();
        }
    }
}
fn run(state: Arc<Shared>) {
    let epoch = Instant::now();
    let mut control = state.control.lock().unwrap();
    while !control.exit {
        if !control.active(Instant::now()) {
            *state.latest.lock().unwrap() = Snapshot::default();
            control = state.changed.wait(control).unwrap();
            continue;
        }
        let s = control.settings.clone();
        drop(control);
        let result = session(&state, &s, epoch);
        control = state.control.lock().unwrap();
        if let Err(error) = result {
            if control.exit || control.settings != s || !control.active(Instant::now()) {
                continue;
            }
            let unsupported = error.starts_with("Unsupported");
            *state.latest.lock().unwrap() = Snapshot {
                status: if unsupported {
                    "unsupported"
                } else {
                    "disconnected"
                },
                error: Some(error),
                mode: s.mode.clone(),
                timestamp_ms: epoch.elapsed().as_millis() as u64,
                features: Features {
                    silent: true,
                    ..Default::default()
                },
                ..Default::default()
            };
            control = state
                .changed
                .wait_timeout(control, Duration::from_secs(2))
                .unwrap()
                .0;
        }
    }
}
fn session(state: &Shared, initial: &Settings, epoch: Instant) -> Result<(), String> {
    let _com = capture::Apartment::enter().map_err(message)?;
    let (endpoint, device) = capture::resolve(&initial.device).map_err(message)?;
    let mut stream = Stream::open(endpoint, device, initial)?;
    let mut checked = Instant::now();
    let mut packet = checked;
    let mut published = None;
    let mut count = 0;
    let mut measured = checked;
    let mut hz = 0.;
    let mut idle = false;
    let mut elapsed = 0.;
    let mut s = initial.clone();
    loop {
        let mut c = state.control.lock().unwrap();
        if !c.active(Instant::now())
            || c.settings.device != initial.device
            || c.settings.resolution != initial.resolution
        {
            return Ok(());
        }
        if c.settings != s {
            s.clone_from(&c.settings);
        }
        let consumers = c.leases.len();
        drop(c);
        if checked.elapsed() >= Duration::from_secs(1) {
            let (_, current) = capture::resolve(&s.device).map_err(message)?;
            if current.id != stream.device.id {
                return Ok(());
            }
            checked = Instant::now();
        }
        let start = Instant::now();
        if stream.drain(&s).map_err(message)? {
            packet = Instant::now();
            idle = false;
            elapsed = start.elapsed().as_secs_f32() * 1000.;
        } else if !idle && packet.elapsed() > Duration::from_millis(120) {
            stream.analyzer = Analyzer::new(stream.rate, s.resolution);
            idle = true;
            elapsed = 0.;
        }
        let quiet = idle || stream.analyzer.sustained_silence();
        let interval = Duration::from_secs_f64(1. / if quiet { 5. } else { s.rate as f64 });
        let now = Instant::now();
        if published.is_none_or(|last: Instant| last.elapsed() >= interval) {
            count += 1;
            if measured.elapsed().as_secs_f32() >= 1. {
                hz = count as f32 / measured.elapsed().as_secs_f32();
                count = 0;
                measured = now;
            }
            *state.latest.lock().unwrap() = Snapshot {
                status: "active",
                mode: s.mode.clone(),
                device: Some(stream.device.clone()),
                timestamp_ms: epoch.elapsed().as_millis() as u64,
                sample_rate: stream.rate,
                features: stream.analyzer.output.clone(),
                discontinuities: stream.gaps,
                packet_ms: stream.packet_ms,
                analysis_ms: elapsed,
                updates_hz: hz,
                consumers,
                error: None,
            };
            published = Some(now);
        }
        let c = state.control.lock().unwrap();
        if c.exit {
            return Ok(());
        }
        let delay = if quiet { 32 } else { 5 };
        drop(
            state
                .changed
                .wait_timeout(c, Duration::from_millis(delay))
                .unwrap(),
        );
    }
}

#[tauri::command]
pub fn audio_config(
    window: WebviewWindow,
    audio: State<Audio>,
    settings: Settings,
) -> Result<(), String> {
    if window.label() != "main" || !settings.valid() {
        return Err("Invalid audio preferences".into());
    }
    let mut c = audio.shared.control.lock().unwrap();
    if c.settings != settings {
        if !settings.enabled
            || settings.mode != c.settings.mode
            || settings.device != c.settings.device
            || settings.resolution != c.settings.resolution
        {
            *audio.shared.latest.lock().unwrap() = Snapshot::default();
        }
        c.settings = settings;
        audio.shared.changed.notify_one();
    }
    Ok(())
}
#[tauri::command]
pub fn audio_read(window: WebviewWindow, audio: State<Audio>, subscribe: bool) -> Snapshot {
    // A minimized WebView2 document can continue reporting itself as visible.
    let subscribe =
        subscribe && !window.is_minimized().unwrap_or(true) && window.is_visible().unwrap_or(false);
    let mut c = audio.shared.control.lock().unwrap();
    let id = window.label().to_owned();
    let now = Instant::now();
    let before = c.active(now);
    if subscribe && c.settings.enabled && c.settings.mode == "system" {
        c.lease(id, now);
    } else {
        c.leases.remove(&id);
    }
    let active = c.active(now);
    if before != active {
        audio.shared.changed.notify_one();
    }
    let latest = audio.shared.latest.lock().unwrap();
    if active && !latest.status.is_empty() {
        return latest.clone();
    }
    let status = if !c.settings.enabled {
        "disabled"
    } else if c.settings.mode == "player" {
        "unsupported"
    } else if active {
        "starting"
    } else {
        "idle"
    };
    Snapshot {
        status,
        mode: c.settings.mode.clone(),
        features: Features {
            silent: true,
            ..Default::default()
        },
        ..Default::default()
    }
}
#[tauri::command]
pub async fn audio_devices() -> Result<Vec<Device>, String> {
    tauri::async_runtime::spawn_blocking(|| capture::devices().map_err(message))
        .await
        .map_err(|e| e.to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn lifecycle() {
        let now = Instant::now();
        let mut c = Control::default();
        c.lease("main".into(), now);
        assert!(!c.active(now));
        c.settings.enabled = true;
        c.lease("main".into(), now);
        c.lease("overlay".into(), now);
        assert!(c.active(now));
        assert_eq!(c.leases.len(), 2);
        c.leases.remove("main");
        assert!(c.active(now));
        assert!(!c.active(now + Duration::from_secs(4)));
        c.settings.mode = "player".into();
        c.lease("main".into(), now);
        assert!(!c.active(now));
        let a = Audio::start().unwrap();
        a.stop();
        a.stop();
    }
    #[test]
    fn invalid_settings() {
        assert!(!Settings {
            rate: 61,
            ..Default::default()
        }
        .valid());
        assert!(!Settings {
            resolution: 1024,
            ..Default::default()
        }
        .valid());
    }
}
