mod artwork;
mod model;
#[cfg(windows)]
mod native;

use artwork::{Cache, Palette};
use model::{Action, Clock, Controls, Playback, Preferences, Session, Track};
use serde::Serialize;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tokio::sync::{mpsc, oneshot};

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    revision: u64,
    sampled_at_ms: u64,
    connected: bool,
    sessions: Vec<Session>,
    windows_current: Option<u64>,
    active: Option<u64>,
    track: Option<Track>,
    generation: u64,
    playback: Playback,
    controls: Controls,
    clock: Clock,
    artwork_id: Option<u64>,
    artwork_status: &'static str,
    palette: Palette,
    error: Option<String>,
}

#[derive(Default)]
struct Shared {
    snapshot: Snapshot,
    artwork: Cache,
}

struct Publisher {
    app: AppHandle,
    tracks: tokio::sync::watch::Sender<Option<crate::lyrics::Track>>,
    shared: Arc<Mutex<Shared>>,
}

impl Publisher {
    fn publish(&self, mut snapshot: Snapshot) {
        {
            let mut shared = self.shared.lock().expect("media state lock");
            snapshot.revision = shared.snapshot.revision;
            snapshot.sampled_at_ms = shared.snapshot.sampled_at_ms;
            if shared.snapshot == snapshot {
                return;
            }
            snapshot.sampled_at_ms = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap_or_default()
                .as_millis() as u64;
            snapshot.revision += 1;
            shared.snapshot = snapshot.clone();
        }
        let track = snapshot
            .track
            .as_ref()
            .filter(|track| !track.title.trim().is_empty())
            .map(|track| crate::lyrics::Track {
                generation: snapshot.generation,
                identity: crate::lyrics::Identity {
                    title: track.title.chars().take(300).collect(),
                    artist: track.artist.chars().take(300).collect(),
                    album: track.album.chars().take(300).collect(),
                    duration_ms: snapshot
                        .clock
                        .duration_ms
                        .map(|ms| (ms / 1000.0).round() as u64 * 1000),
                },
            });
        self.tracks.send_if_modified(|current| {
            if *current == track {
                false
            } else {
                *current = track;
                true
            }
        });
        for label in [
            "main",
            crate::visual::PRESENTATION,
            crate::visual::LIGHTING,
            "lyrics-overlay",
        ] {
            if self.app.get_webview_window(label).is_some() {
                let _ = self.app.emit_to(label, "media-state", &snapshot);
            }
        }
    }
}

enum Request {
    Preferences(Preferences),
    Control {
        session: u64,
        generation: u64,
        action: Action,
        position_ms: Option<f64>,
        reply: oneshot::Sender<Result<(), String>>,
    },
}

pub struct Media {
    shared: Arc<Mutex<Shared>>,
    requests: mpsc::Sender<Request>,
    worker: Mutex<Option<Worker>>,
}

struct Worker {
    stop: oneshot::Sender<()>,
    thread: std::thread::JoinHandle<()>,
}

impl Media {
    pub fn playing(&self) -> bool {
        self.shared.lock().is_ok_and(|s| {
            s.snapshot.active.is_some() && matches!(s.snapshot.playback, Playback::Playing)
        })
    }

    pub fn start(
        app: AppHandle,
        tracks: tokio::sync::watch::Sender<Option<crate::lyrics::Track>>,
    ) -> Self {
        let shared = Arc::new(Mutex::new(Shared::default()));
        let publisher = Publisher {
            app,
            tracks,
            shared: shared.clone(),
        };
        let (requests, receiver) = mpsc::channel(24);
        let (stop, shutdown) = oneshot::channel();
        let thread = std::thread::spawn(move || {
            #[cfg(windows)]
            native::run(publisher, receiver, shutdown);
            #[cfg(not(windows))]
            {
                let _ = (receiver, shutdown);
                publisher.publish(Snapshot {
                    error: Some("Windows media sessions are unavailable on this platform".into()),
                    ..Snapshot::default()
                });
            }
        });
        Self {
            shared,
            requests,
            worker: Mutex::new(Some(Worker { stop, thread })),
        }
    }

    pub fn stop(&self) {
        if let Some(worker) = self.worker.lock().expect("media thread lock").take() {
            let _ = worker.stop.send(());
            let _ = worker.thread.join();
        }
    }
}

#[tauri::command]
pub fn media_state(media: tauri::State<'_, Media>) -> Snapshot {
    media
        .shared
        .lock()
        .expect("media state lock")
        .snapshot
        .clone()
}

#[tauri::command]
pub fn media_preferences(
    window: WebviewWindow,
    media: tauri::State<'_, Media>,
    mut preferences: Preferences,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Only Control Centre can set media preferences".into());
    }
    if preferences.whitelist.len() > 128
        || preferences
            .preferred
            .iter()
            .chain(&preferences.whitelist)
            .any(|id| id.is_empty() || id.len() > 512)
    {
        return Err("Invalid player preferences".into());
    }
    preferences.whitelist.sort_unstable();
    preferences.whitelist.dedup();
    media
        .requests
        .try_send(Request::Preferences(preferences))
        .map_err(|_| "Media engine unavailable or busy".into())
}

#[tauri::command]
pub async fn media_control(
    window: WebviewWindow,
    media: tauri::State<'_, Media>,
    session: u64,
    generation: u64,
    action: Action,
    position_ms: Option<f64>,
) -> Result<(), String> {
    if !matches!(window.label(), "main" | crate::visual::PRESENTATION) {
        return Err("This window cannot control media".into());
    }
    {
        let shared = media.shared.lock().expect("media state lock");
        model::validate_target(
            shared.snapshot.active,
            shared.snapshot.generation,
            session,
            generation,
        )?;
    }
    let (reply, response) = oneshot::channel();
    media
        .requests
        .try_send(Request::Control {
            session,
            generation,
            action,
            position_ms,
            reply,
        })
        .map_err(|_| "Media engine unavailable or busy".to_owned())?;
    tokio::time::timeout(std::time::Duration::from_secs(5), response)
        .await
        .map_err(|_| "Media control response timed out".to_owned())?
        .map_err(|_| "The media engine stopped".to_owned())?
}

#[tauri::command]
pub fn media_artwork(
    media: tauri::State<'_, Media>,
    id: u64,
) -> Result<tauri::ipc::Response, String> {
    let artwork = {
        let shared = media.shared.lock().expect("media state lock");
        if shared.snapshot.artwork_id != Some(id) {
            return Err("Artwork is no longer active".into());
        }
        shared.artwork.by_id(id)
    };
    artwork
        .map(|artwork| tauri::ipc::Response::new(artwork.bytes.clone()))
        .ok_or_else(|| "Artwork is unavailable".into())
}
