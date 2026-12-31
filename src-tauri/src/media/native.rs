use super::{
    artwork::{self, Palette},
    model::{
        self, Action, Controls, Generation, Playback, Preferences, Sample, Session, Timeline, Track,
    },
    Publisher, Request, Snapshot,
};
use std::{
    sync::{
        atomic::{AtomicU8, Ordering},
        Arc,
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tokio::{
    sync::{mpsc, oneshot, Semaphore},
    task::JoinHandle,
    time::{sleep, timeout},
};
use windows::{
    Foundation::TypedEventHandler,
    Media::Control::{
        GlobalSystemMediaTransportControlsSession as NativeSession,
        GlobalSystemMediaTransportControlsSessionManager as Manager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as Status,
    },
    Storage::Streams::{DataReader, IRandomAccessStreamReference},
    Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
};

const DISCOVER: u8 = 1;
const META: u8 = 2;
const PLAYBACK: u8 = 4;
const TIMELINE: u8 = 8;
const API_TIMEOUT: Duration = Duration::from_millis(1800);
const METADATA_REFRESH: Duration = Duration::from_secs(12);
const IDLE_REFRESH: Duration = Duration::from_secs(20);

#[derive(Clone)]
struct Signal {
    bits: Arc<AtomicU8>,
    wake: mpsc::Sender<()>,
}

impl Signal {
    fn new(wake: mpsc::Sender<()>) -> Self {
        Self {
            bits: Arc::new(AtomicU8::new(0)),
            wake,
        }
    }
    fn notify(&self, mask: u8) {
        self.bits.fetch_or(mask, Ordering::Release);
        let _ = self.wake.try_send(());
    }
    fn take(&self) -> u8 {
        self.bits.swap(0, Ordering::AcqRel)
    }
    fn pending(&self, mask: u8) -> bool {
        self.bits.load(Ordering::Acquire) & mask != 0
    }
}

struct ManagerEvents {
    manager: Manager,
    sessions: Option<i64>,
    current: Option<i64>,
}
impl ManagerEvents {
    fn new(manager: Manager, signal: &Signal) -> Self {
        let changed = signal.clone();
        let sessions = manager
            .SessionsChanged(&TypedEventHandler::new(move |_, _| {
                changed.notify(DISCOVER);
                Ok(())
            }))
            .ok();
        let changed = signal.clone();
        let current = manager
            .CurrentSessionChanged(&TypedEventHandler::new(move |_, _| {
                changed.notify(DISCOVER);
                Ok(())
            }))
            .ok();
        Self {
            manager,
            sessions,
            current,
        }
    }
}
impl Drop for ManagerEvents {
    fn drop(&mut self) {
        if let Some(token) = self.sessions {
            let _ = self.manager.RemoveSessionsChanged(token);
        }
        if let Some(token) = self.current {
            let _ = self.manager.RemoveCurrentSessionChanged(token);
        }
    }
}

struct Active {
    session: NativeSession,
    signal: Signal,
    metadata: Option<i64>,
    playback: Option<i64>,
    timeline: Option<i64>,
}
impl Active {
    fn new(session: NativeSession, wake: mpsc::Sender<()>) -> Self {
        let signal = Signal::new(wake);
        let changed = signal.clone();
        let metadata = session
            .MediaPropertiesChanged(&TypedEventHandler::new(move |_, _| {
                changed.notify(META);
                Ok(())
            }))
            .ok();
        let changed = signal.clone();
        let playback = session
            .PlaybackInfoChanged(&TypedEventHandler::new(move |_, _| {
                changed.notify(PLAYBACK);
                Ok(())
            }))
            .ok();
        let changed = signal.clone();
        let timeline = session
            .TimelinePropertiesChanged(&TypedEventHandler::new(move |_, _| {
                changed.notify(TIMELINE);
                Ok(())
            }))
            .ok();
        Self {
            session,
            signal,
            metadata,
            playback,
            timeline,
        }
    }
}
impl Drop for Active {
    fn drop(&mut self) {
        if let Some(token) = self.metadata {
            let _ = self.session.RemoveMediaPropertiesChanged(token);
        }
        if let Some(token) = self.playback {
            let _ = self.session.RemovePlaybackInfoChanged(token);
        }
        if let Some(token) = self.timeline {
            let _ = self.session.RemoveTimelinePropertiesChanged(token);
        }
    }
}

struct Known {
    id: u64,
    session: NativeSession,
    item: Session,
}

type ImageResult = Result<(Vec<u8>, Palette), String>;
struct ArtworkResult {
    generation: Generation,
    key: String,
    image: ImageResult,
}

struct Engine {
    publisher: Publisher,
    snapshot: Snapshot,
    known: Vec<Known>,
    active: Option<Active>,
    next_id: u64,
    preferences: Preferences,
    generation: Generation,
    timeline: Timeline,
    track_key: Option<String>,
    playback_error: Option<String>,
    metadata_error: Option<String>,
    artwork_error: Option<String>,
    artwork_task: Option<JoinHandle<()>>,
    artwork_attempts: u8,
    artwork_tx: mpsc::Sender<ArtworkResult>,
    artwork_slot: Arc<Semaphore>,
    wake: mpsc::Sender<()>,
}

impl Drop for Engine {
    fn drop(&mut self) {
        if let Some(task) = self.artwork_task.take() {
            task.abort();
        }
    }
}

impl Engine {
    fn publish(&mut self) {
        self.snapshot.generation = self.generation.0;
        self.snapshot.clock = self.timeline.at(Instant::now());
        self.snapshot.error = self
            .playback_error
            .as_ref()
            .or(self.metadata_error.as_ref())
            .or(self.artwork_error.as_ref())
            .cloned();
        self.publisher.publish(self.snapshot.clone());
    }

    fn discover(&mut self, manager: &Manager) -> windows::core::Result<()> {
        let sessions = manager.GetSessions()?;
        let current = manager.GetCurrentSession().ok();
        let mut previous = std::mem::take(&mut self.known);
        let mut candidates = Vec::new();
        for index in 0..sessions.Size()? {
            let Ok(session) = sessions.GetAt(index) else {
                continue;
            };
            let Some(player_id) = session
                .SourceAppUserModelId()
                .ok()
                .map(|id| id.to_string())
                .filter(|id| !id.is_empty())
            else {
                continue;
            };
            candidates.push((session, player_id));
        }
        for (session, player_id) in &candidates {
            let unique_source = candidates
                .iter()
                .filter(|(_, source)| source == player_id)
                .count()
                == 1
                && previous
                    .iter()
                    .filter(|old| &old.item.player_id == player_id)
                    .count()
                    == 1;
            let id = previous
                .iter()
                .position(|old| &old.session == session)
                .or_else(|| {
                    unique_source
                        .then(|| {
                            previous
                                .iter()
                                .position(|old| &old.item.player_id == player_id)
                        })
                        .flatten()
                })
                .map_or_else(
                    || {
                        self.next_id += 1;
                        self.next_id
                    },
                    |index| previous.swap_remove(index).id,
                );
            let state = session
                .GetPlaybackInfo()
                .and_then(|info| info.PlaybackStatus())
                .map(playback)
                .unwrap_or_default();
            let item = Session {
                id,
                player: model::player_name(player_id),
                player_id: player_id.clone(),
                state,
            };
            self.known.push(Known {
                id,
                session: session.clone(),
                item,
            });
        }
        self.snapshot.windows_current = self
            .known
            .iter()
            .find(|known| Some(&known.session) == current.as_ref())
            .map(|known| known.id)
            .or_else(|| {
                let source = current.as_ref()?.SourceAppUserModelId().ok()?.to_string();
                let mut matches = self
                    .known
                    .iter()
                    .filter(|known| known.item.player_id == source);
                let id = matches.next()?.id;
                matches.next().is_none().then_some(id)
            });
        self.snapshot.sessions = self.known.iter().map(|known| known.item.clone()).collect();
        self.snapshot.sessions.sort_by_key(|session| session.id);
        Ok(())
    }

    fn select(&mut self) -> bool {
        let selected = model::choose(
            &self.snapshot.sessions,
            self.snapshot.windows_current,
            self.snapshot.active,
            &self.preferences,
        );
        if selected == self.snapshot.active {
            return false;
        }
        self.snapshot.active = selected;
        self.active = selected
            .and_then(|id| self.known.iter().find(|known| known.id == id))
            .map(|known| Active::new(known.session.clone(), self.wake.clone()));
        self.timeline = Timeline::new(Instant::now());
        self.snapshot.track = None;
        self.snapshot.controls = Controls::default();
        self.snapshot.playback = Playback::Unknown;
        self.track_key = None;
        self.playback_error = None;
        self.metadata_error = None;
        self.reset_artwork();
        self.publish();
        true
    }

    fn reset_artwork(&mut self) {
        self.generation.advance();
        if let Some(task) = self.artwork_task.take() {
            task.abort();
        }
        self.artwork_attempts = 0;
        self.snapshot.artwork_id = None;
        self.snapshot.palette = Palette::default();
        self.snapshot.artwork_status = if self.active.is_some() {
            "Waiting for track"
        } else {
            "No active session"
        };
        self.artwork_error = None;
    }

    fn set_artwork(&mut self, art: &artwork::Artwork) {
        self.snapshot.artwork_id = Some(art.id);
        self.snapshot.palette = art.palette.clone();
        self.snapshot.artwork_status = "Artwork ready";
        self.artwork_error = None;
    }

    async fn metadata(&mut self, manager_signal: &Signal) {
        let Some(active) = &self.active else {
            return;
        };
        let response = match active.session.TryGetMediaPropertiesAsync() {
            Ok(operation) => timeout(API_TIMEOUT, operation)
                .await
                .map_err(|_| "Track metadata timed out".to_owned())
                .and_then(|result| result.map_err(|error| error.to_string())),
            Err(error) => Err(error.to_string()),
        };
        if manager_signal.pending(DISCOVER) || active.signal.pending(META) {
            active.signal.notify(META);
            return;
        }
        let properties = match response {
            Ok(properties) => properties,
            Err(error) => {
                self.metadata_error = Some(error);
                return;
            }
        };
        self.metadata_error = None;
        let track = Track {
            title: properties
                .Title()
                .map(|value| value.to_string())
                .unwrap_or_default(),
            artist: properties
                .Artist()
                .map(|value| value.to_string())
                .unwrap_or_default(),
            album: properties
                .AlbumTitle()
                .map(|value| value.to_string())
                .unwrap_or_default(),
        };
        let source = active
            .session
            .SourceAppUserModelId()
            .map(|id| id.to_string())
            .unwrap_or_default();
        let key = format!(
            "{:?}",
            (
                &source,
                &track.title,
                &track.artist,
                &track.album,
                properties.TrackNumber().unwrap_or_default()
            )
        );
        let changed = self.track_key.as_ref() != Some(&key);
        if changed {
            if self.track_key.is_some() {
                self.timeline.reset_track(Instant::now());
            }
            self.reset_artwork();
            self.track_key = Some(key.clone());
        }
        self.snapshot.track = Some(track);
        // Some players announce a track before the thumbnail stream is readable.
        // Retry on subsequent metadata refreshes without polling or overlapping reads.
        if self.snapshot.artwork_id.is_some()
            || self.artwork_task.is_some()
            || self.artwork_attempts >= 3
        {
            return;
        }
        let hit = self
            .publisher
            .shared
            .lock()
            .expect("media state lock")
            .artwork
            .find(&key);
        if let Some(art) = hit {
            self.set_artwork(&art);
        } else if let Ok(thumbnail) = properties.Thumbnail() {
            self.artwork_attempts += 1;
            self.snapshot.artwork_status = "Loading artwork";
            let sender = self.artwork_tx.clone();
            let generation = self.generation;
            let slot = self.artwork_slot.clone();
            self.artwork_task = Some(tokio::task::spawn_local(async move {
                let Ok(permit) = slot.acquire_owned().await else {
                    return;
                };
                let image = match read_artwork(thumbnail).await {
                    Ok(bytes) => tokio::task::spawn_blocking(move || {
                        let _permit = permit;
                        artwork::decode(&bytes)
                    })
                    .await
                    .unwrap_or_else(|error| Err(error.to_string())),
                    Err(error) => Err(error),
                };
                let _ = sender
                    .send(ArtworkResult {
                        generation,
                        key,
                        image,
                    })
                    .await;
            }));
        } else {
            self.snapshot.artwork_status = "Player did not supply artwork";
        }
    }

    fn artwork_completed(&mut self, result: ArtworkResult) {
        if !self.generation.accepts(result.generation)
            || self.track_key.as_ref() != Some(&result.key)
        {
            return;
        }
        self.artwork_task = None;
        match result.image {
            Ok((bytes, palette)) => {
                let art = self
                    .publisher
                    .shared
                    .lock()
                    .expect("media state lock")
                    .artwork
                    .insert(result.key, bytes, palette);
                self.set_artwork(&art);
            }
            Err(error) => {
                self.snapshot.artwork_status = "Artwork unavailable";
                self.artwork_error = Some(error);
            }
        }
    }

    fn reconcile(&mut self) {
        let Some(active) = &self.active else {
            return;
        };
        let native = &active.session;
        let info = native.GetPlaybackInfo().ok();
        self.snapshot.playback = info
            .as_ref()
            .and_then(|info| info.PlaybackStatus().ok())
            .map(playback)
            .unwrap_or_default();
        let rate = info
            .as_ref()
            .and_then(|info| info.PlaybackRate().ok())
            .and_then(|rate| rate.Value().ok())
            .filter(|rate| rate.is_finite() && *rate >= 0.0 && *rate <= 16.0)
            .unwrap_or(1.0);
        let sample = read_timeline(native);
        self.snapshot.controls = info
            .as_ref()
            .and_then(|info| info.Controls().ok())
            .map_or_else(Controls::default, |controls| Controls {
                play: controls.IsPlayEnabled().unwrap_or(false),
                pause: controls.IsPauseEnabled().unwrap_or(false),
                toggle: controls.IsPlayPauseToggleEnabled().unwrap_or(false),
                next: controls.IsNextEnabled().unwrap_or(false),
                previous: controls.IsPreviousEnabled().unwrap_or(false),
                seek: controls.IsPlaybackPositionEnabled().unwrap_or(false)
                    && sample.is_some_and(|sample| sample.seek_max_ms > sample.seek_min_ms),
            });
        self.timeline
            .reconcile(sample, self.snapshot.playback, rate, Instant::now());
    }

    async fn command(
        &mut self,
        session: u64,
        generation: u64,
        action: Action,
        position_ms: Option<f64>,
    ) -> Result<(), String> {
        model::validate_target(self.snapshot.active, self.generation.0, session, generation)?;
        self.reconcile();
        let native = &self.active.as_ref().ok_or("No active player")?.session;
        if !self.snapshot.controls.permits(action) {
            return Err("The active player does not support this command".into());
        }
        let operation = match action {
            Action::Play => native.TryPlayAsync(),
            Action::Pause => native.TryPauseAsync(),
            Action::Toggle => native.TryTogglePlayPauseAsync(),
            Action::Next => native.TrySkipNextAsync(),
            Action::Previous => native.TrySkipPreviousAsync(),
            Action::Seek => {
                let clock = self.timeline.at(Instant::now());
                let position = position_ms
                    .filter(|position| {
                        position.is_finite()
                            && *position >= clock.seek_min_ms
                            && *position <= clock.seek_max_ms
                    })
                    .ok_or("Seek position is outside the player's available range")?;
                let start = native
                    .GetTimelineProperties()
                    .and_then(|timeline| timeline.StartTime())
                    .map_err(|error| error.to_string())?
                    .Duration;
                native.TryChangePlaybackPositionAsync(
                    start.saturating_add((position * 10_000.0).round() as i64),
                )
            }
        }
        .map_err(|error| error.to_string())?;
        let success = timeout(API_TIMEOUT, operation)
            .await
            .map_err(|_| "The media player did not respond in time")?
            .map_err(|error| error.to_string())?;
        if !success {
            return Err("The media player rejected the command".into());
        }
        if let (Action::Seek, Some(position)) = (action, position_ms) {
            self.timeline.accepted_seek(position, Instant::now());
        }
        Ok(())
    }
}

fn playback(status: Status) -> Playback {
    match status {
        Status::Playing => Playback::Playing,
        Status::Paused => Playback::Paused,
        Status::Stopped | Status::Closed => Playback::Stopped,
        Status::Changing => Playback::Changing,
        _ => Playback::Unknown,
    }
}

fn read_timeline(session: &NativeSession) -> Option<Sample> {
    let timeline = session.GetTimelineProperties().ok()?;
    let start = timeline.StartTime().ok()?.Duration;
    let end = timeline.EndTime().ok()?.Duration;
    let updated_ticks = timeline.LastUpdatedTime().ok()?.UniversalTime;
    let now = SystemTime::now().duration_since(UNIX_EPOCH).ok()?;
    let utc_ticks = 116_444_736_000_000_000_i64.saturating_add((now.as_nanos() / 100) as i64);
    let age = utc_ticks.saturating_sub(updated_ticks);
    let ms = |ticks: i64| ticks as f64 / 10_000.0;
    let relative = |ticks: i64| ms(ticks.saturating_sub(start).max(0));
    let ranges = (
        timeline.MinSeekTime().ok()?.Duration,
        timeline.MaxSeekTime().ok()?.Duration,
    );
    let position_ms = relative(timeline.Position().ok()?.Duration);
    if updated_ticks <= 0 && end <= start && position_ms == 0.0 {
        return None;
    }
    Some(Sample {
        position_ms,
        duration_ms: (end > start).then(|| relative(end)),
        seek_min_ms: relative(ranges.0),
        seek_max_ms: relative(ranges.1),
        updated_ticks,
        age_ms: if updated_ticks > 0 && age > 0 && age < 864_000_000_000 {
            ms(age)
        } else {
            0.0
        },
    })
}

async fn read_artwork(thumbnail: IRandomAccessStreamReference) -> Result<Vec<u8>, String> {
    timeout(Duration::from_secs(3), async {
        let stream = thumbnail.OpenReadAsync()?.await?;
        let size = stream.Size()?;
        if size == 0 || size > artwork::MAX_INPUT {
            return Ok(Err("Artwork stream is empty or exceeds 8 MiB".into()));
        }
        let data = DataReader::CreateDataReader(&stream.GetInputStreamAt(0)?)?;
        let loaded = data.LoadAsync(size as u32)?.await?;
        if u64::from(loaded) != size {
            return Ok(Err("Incomplete artwork stream".into()));
        }
        let mut bytes = vec![0; loaded as usize];
        data.ReadBytes(&mut bytes)?;
        Ok::<_, windows::core::Error>(Ok(bytes))
    })
    .await
    .map_err(|_| "Artwork stream timed out".to_owned())?
    .map_err(|error| error.to_string())?
}

async fn serve(publisher: Publisher, mut requests: mpsc::Receiver<Request>) {
    let mut preferences = Preferences::default();
    let manager = loop {
        let result = match Manager::RequestAsync() {
            Ok(operation) => timeout(API_TIMEOUT, operation)
                .await
                .map_err(|_| "GSMTC initialization timed out".to_owned())
                .and_then(|result| result.map_err(|error| error.to_string())),
            Err(error) => Err(error.to_string()),
        };
        match result {
            Ok(manager) => break manager,
            Err(error) => publisher.publish(Snapshot {
                error: Some(error),
                ..Snapshot::default()
            }),
        }
        let retry = sleep(IDLE_REFRESH);
        tokio::pin!(retry);
        loop {
            tokio::select! {
                _ = &mut retry => break,
                request = requests.recv() => match request {
                    Some(Request::Preferences(value)) => preferences = value,
                    Some(Request::Control { reply, .. }) => { let _ = reply.send(Err("GSMTC is unavailable".into())); }
                    None => return,
                },
            }
        }
    };
    let (wake, mut events) = mpsc::channel(1);
    let manager_signal = Signal::new(wake.clone());
    let manager = ManagerEvents::new(manager, &manager_signal);
    let (artwork_tx, mut artwork_rx) = mpsc::channel(2);
    let mut engine = Engine {
        publisher,
        snapshot: Snapshot {
            connected: true,
            artwork_status: "No active session",
            ..Snapshot::default()
        },
        known: Vec::new(),
        active: None,
        next_id: 0,
        preferences,
        generation: Generation::default(),
        timeline: Timeline::new(Instant::now()),
        track_key: None,
        playback_error: None,
        metadata_error: None,
        artwork_error: None,
        artwork_task: None,
        artwork_attempts: 0,
        artwork_tx,
        artwork_slot: Arc::new(Semaphore::new(1)),
        wake,
    };
    let mut discover = true;
    let mut refresh = true;
    let mut meta = false;
    let mut last_metadata = None;
    let mut next_reconcile = tokio::time::Instant::now() + model::RECONCILE;
    loop {
        let bits = engine
            .active
            .as_ref()
            .map_or(0, |active| active.signal.take());
        let manager_changed = manager_signal.take() != 0;
        if discover || manager_changed || bits & PLAYBACK != 0 {
            match engine.discover(&manager.manager) {
                Ok(()) => {
                    engine.snapshot.connected = true;
                    if engine.select() {
                        meta = true;
                    }
                }
                Err(error) => {
                    engine.snapshot.connected = false;
                    engine.known.clear();
                    engine.snapshot.sessions.clear();
                    engine.snapshot.windows_current = None;
                    engine.select();
                    engine.metadata_error = Some(error.to_string());
                }
            }
        }
        if engine.active.is_some()
            && (meta
                || bits & META != 0
                || (discover
                    && last_metadata
                        .is_none_or(|last: Instant| last.elapsed() >= METADATA_REFRESH)))
        {
            last_metadata = Some(Instant::now());
            engine.metadata(&manager_signal).await;
            refresh = true;
        }
        if refresh || bits & (TIMELINE | PLAYBACK) != 0 {
            engine.reconcile();
        }
        engine.publish();
        if discover {
            next_reconcile = tokio::time::Instant::now()
                + if engine.snapshot.sessions.is_empty() {
                    IDLE_REFRESH
                } else {
                    model::RECONCILE
                };
        }
        discover = false;
        refresh = false;
        meta = false;
        tokio::select! {
            biased;
            _ = tokio::time::sleep_until(next_reconcile) => { discover = true; refresh = true; }
            _ = events.recv() => {
                if manager_signal.pending(DISCOVER) && engine.snapshot.sessions.is_empty() {
                    next_reconcile = tokio::time::Instant::now() + model::RECONCILE;
                }
            }
            request = requests.recv() => match request {
                Some(Request::Preferences(preferences)) => {
                    engine.preferences = preferences;
                    if engine.select() { meta = true; refresh = true; }
                }
                Some(Request::Control { session, generation, action, position_ms, reply }) => {
                    if !reply.is_closed() {
                        let result = engine.command(session, generation, action, position_ms).await;
                        engine.playback_error = result.as_ref().err().cloned();
                        if result.is_ok() && matches!(action, Action::Next | Action::Previous) {
                            last_metadata = None;
                        }
                        let _ = reply.send(result);
                        refresh = true;
                    }
                }
                None => break,
            },
            result = artwork_rx.recv() => {
                if let Some(result) = result { engine.artwork_completed(result); }
            }
        }
    }
}

pub fn run(
    publisher: Publisher,
    requests: mpsc::Receiver<Request>,
    shutdown: oneshot::Receiver<()>,
) {
    // The dedicated worker stays on this thread, which owns its WinRT apartment.
    let initialized = unsafe { RoInitialize(RO_INIT_MULTITHREADED) };
    if let Err(error) = initialized {
        publisher.publish(Snapshot {
            error: Some(error.to_string()),
            ..Snapshot::default()
        });
        return;
    }
    struct Apartment;
    impl Drop for Apartment {
        fn drop(&mut self) {
            // Balances the successful RoInitialize on this same worker thread.
            unsafe { RoUninitialize() };
        }
    }
    let _apartment = Apartment;
    let runtime = match tokio::runtime::Builder::new_current_thread()
        .enable_time()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            publisher.publish(Snapshot {
                error: Some(error.to_string()),
                ..Snapshot::default()
            });
            return;
        }
    };
    tokio::task::LocalSet::new().block_on(&runtime, async {
        tokio::select! {
            biased;
            _ = shutdown => {},
            _ = serve(publisher, requests) => {},
        }
    });
}
