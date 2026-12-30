mod appearance;
mod cache;
mod emoji;
mod matching;
mod model;
mod parser;
mod provider;

pub use model::{Identity, Track};

use appearance::Appearance;
use cache::{Saved, SessionCache, Store};
use emoji::{AnnotationCache, Frequency};
use matching::Candidate;
use model::{Annotation, Confidence, Document, Format, Source, Timing};
use provider::{Error, Lookup, Lrclib, Provider};
use serde::{Deserialize, Serialize};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tokio::sync::{mpsc, oneshot, watch};

#[derive(Clone, Deserialize, Default, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    online: bool,
    contact: String,
    global_offset_ms: i32,
    #[serde(default)]
    appearance: Appearance,
}

#[derive(Clone, Debug, PartialEq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct View {
    revision: u64,
    generation: Option<u64>,
    status: &'static str,
    track: Option<Identity>,
    provider: Option<Source>,
    capabilities: Vec<Timing>,
    timing: Timing,
    format: Option<Format>,
    confidence: Option<Confidence>,
    cache: &'static str,
    storage: &'static str,
    global_offset_ms: i32,
    track_offset_ms: i32,
    file_offset_ms: i64,
    document_id: Option<u64>,
    appearance: Appearance,
    annotation_revision: u64,
    annotation_count: usize,
    manual: bool,
    candidates: Vec<Candidate>,
    error: Option<String>,
}

#[derive(Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Edit {
    Retry,
    Search { query: String },
    Select { id: u64 },
    Import { name: String, text: String },
    Restore,
    Offset { milliseconds: i32 },
}

enum Request {
    Settings(Settings),
    Edit {
        generation: u64,
        edit: Edit,
        reply: oneshot::Sender<Result<(), String>>,
    },
}

#[derive(Default)]
struct Shared {
    view: View,
    document: Option<Arc<Document>>,
    annotations: Arc<Vec<Annotation>>,
}

pub struct Lyrics {
    tx: mpsc::Sender<Request>,
    shared: Arc<Mutex<Shared>>,
    worker: Mutex<Option<(oneshot::Sender<()>, std::thread::JoinHandle<()>)>>,
}

impl Lyrics {
    pub fn start(app: AppHandle) -> (Self, watch::Sender<Option<Track>>) {
        let (tx, requests) = mpsc::channel(24);
        let (track_tx, tracks) = watch::channel(None);
        let (stop, shutdown) = oneshot::channel();
        let shared = Arc::new(Mutex::new(Shared::default()));
        let state = shared.clone();
        let thread = std::thread::spawn(move || {
            let rt = match tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .build()
            {
                Ok(runtime) => runtime,
                Err(_) => return,
            };
            tokio::task::LocalSet::new().block_on(&rt, async {
                tokio::select! { biased;
                    _ = shutdown => {},
                    _ = serve(app, requests, tracks, state) => {}
                }
            });
        });
        (
            Self {
                tx,
                shared,
                worker: Mutex::new(Some((stop, thread))),
            },
            track_tx,
        )
    }

    pub fn stop(&self) {
        if let Some((stop, thread)) = self.worker.lock().expect("lyrics worker lock").take() {
            let _ = stop.send(());
            let _ = thread.join();
        }
    }
}

enum Query {
    Automatic,
    Search(String),
    Select(u64),
}
enum Outcome {
    Lookup(Lookup),
    Search(Vec<Candidate>),
    Selected(u64, Document),
}
struct Completion {
    generation: u64,
    token: u64,
    result: Result<Outcome, Error>,
}

fn is_current(generation: Option<u64>, token: u64, reply: &Completion) -> bool {
    generation == Some(reply.generation) && token == reply.token
}

struct Engine {
    app: AppHandle,
    shared: Arc<Mutex<Shared>>,
    view: View,
    track: Option<Track>,
    settings: Settings,
    store: Option<Store>,
    provider: Option<Lrclib>,
    saved: Saved,
    cache: SessionCache,
    annotation_cache: AnnotationCache,
    annotations: Arc<Vec<Annotation>>,
    document: Option<Arc<Document>>,
    next_document: u64,
    token: u64,
    pending: Option<tokio::task::JoinHandle<()>>,
    result_tx: mpsc::Sender<Completion>,
}

impl Engine {
    fn publish(&mut self) {
        {
            let mut state = self.shared.lock().expect("lyrics state lock");
            if state.view == self.view {
                return;
            }
            self.view.revision += 1;
            state.view = self.view.clone();
            state.document = self.document.clone();
            state.annotations = self.annotations.clone();
        }
        for name in ["main", crate::visual::PRESENTATION, "lyrics-overlay"] {
            if self.app.get_webview_window(name).is_some() {
                let _ = self.app.emit_to(name, "lyrics-state", &self.view);
            }
        }
    }

    fn cancel(&mut self) {
        self.token += 1;
        if let Some(task) = self.pending.take() {
            task.abort();
        }
    }

    fn track_changed(&mut self, track: Option<Track>) {
        let same = self
            .track
            .as_ref()
            .zip(track.as_ref())
            .is_some_and(|(old, new)| old.generation == new.generation);
        let duration_ready = self
            .track
            .as_ref()
            .is_some_and(|old| old.identity.duration_ms.is_none())
            && track
                .as_ref()
                .is_some_and(|new| new.identity.duration_ms.is_some());
        self.track = track;
        self.view.track = self.track.as_ref().map(|track| track.identity.clone());
        if same
            && self.view.status != "needsMetadata"
            && !(duration_ready
                && self.document.is_none()
                && matches!(self.view.status, "review" | "missing" | "loading"))
        {
            return;
        }
        self.view.generation = self.track.as_ref().map(|track| track.generation);
        self.saved = self.store.as_ref().zip(self.track.as_ref()).map_or_else(
            Saved::default,
            |(db, track)| {
                db.load(&track.identity).unwrap_or_else(|_| Saved {
                    corrupt: true,
                    ..Saved::default()
                })
            },
        );
        self.view.track_offset_ms = self.saved.offset;
        self.view.manual = self.saved.document.is_some() || self.saved.choice.is_some();
        self.reload(false);
    }

    fn set_document(&mut self, document: Option<Arc<Document>>) {
        self.document = document;
        self.view.document_id = self.document.as_ref().map(|_| {
            self.next_document += 1;
            self.next_document
        });
        self.view.format = self.document.as_ref().map(|doc| doc.format);
        self.view.timing = self
            .document
            .as_ref()
            .map_or(Timing::None, |doc| doc.timing);
        self.view.provider = self.document.as_ref().map(|doc| doc.source);
        self.view.confidence = self.document.as_ref().map(|doc| doc.confidence);
        self.view.file_offset_ms = self.document.as_ref().map_or(0, |doc| doc.file_offset_ms);
        self.refresh_annotations();
    }

    fn refresh_annotations(&mut self) {
        self.annotations = self
            .document
            .as_ref()
            .filter(|_| self.view.appearance.frequency != Frequency::Off)
            .map(|doc| {
                self.annotation_cache
                    .get(doc, self.view.appearance.frequency)
            })
            .unwrap_or_default();
        self.view.annotation_revision += 1;
        self.view.annotation_count = self.annotations.len();
    }

    fn loaded(&mut self, document: Arc<Document>, cache: &'static str) {
        self.view.status = if document.format == Format::Instrumental {
            "instrumental"
        } else {
            "ready"
        };
        self.view.cache = cache;
        self.set_document(Some(document));
    }

    fn reload(&mut self, force: bool) {
        self.cancel();
        self.set_document(None);
        self.view.candidates.clear();
        self.view.error = self
            .saved
            .corrupt
            .then(|| "An invalid cache entry was ignored".into());
        self.view.cache = "miss";
        let Some(track) = self.track.clone() else {
            self.view.status = "noTrack";
            self.view.cache = "idle";
            return;
        };
        if let Some(document) = &self.saved.document {
            self.loaded(Arc::new(document.clone()), "local");
            return;
        }
        if !force {
            if let Some(document) = self.cache.get(&track.identity, self.saved.choice) {
                self.loaded(document, "memoryHit");
                return;
            }
            if self.saved.choice.is_none()
                && self
                    .store
                    .as_ref()
                    .is_some_and(|db| db.recently_missing(&track.identity))
            {
                self.view.status = "missing";
                self.view.cache = "negativeHit";
                self.view.provider = Some(Source::Lrclib);
                return;
            }
        }
        if !self.settings.online {
            self.view.status = "offline";
            return;
        }
        if self.saved.choice.is_none() && track.identity.artist.trim().is_empty() {
            self.view.status = "needsMetadata";
            return;
        }
        let query = self.saved.choice.map_or(Query::Automatic, Query::Select);
        self.fetch(track, query);
    }

    fn fetch(&mut self, track: Track, query: Query) {
        self.cancel();
        let Some(provider) = self.provider.clone() else {
            self.view.status = "error";
            self.view.error = Some(Error::Unavailable.message().into());
            return;
        };
        if !self.settings.online || provider::valid_contact(&self.settings.contact).is_none() {
            self.view.status = "offline";
            self.view.error = Some(Error::Unconfigured.message().into());
            return;
        }
        if self.document.is_none() {
            self.view.provider = Some(provider.identity());
        }
        self.view.status = if matches!(query, Query::Search(_)) {
            "searching"
        } else {
            "loading"
        };
        self.view.error = None;
        let contact = self.settings.contact.clone();
        let token = self.token;
        let sender = self.result_tx.clone();
        self.pending = Some(tokio::task::spawn_local(async move {
            let result = match query {
                Query::Automatic => provider
                    .lookup(&track.identity, &contact)
                    .await
                    .map(Outcome::Lookup),
                Query::Search(query) => provider
                    .search(&query, &contact)
                    .await
                    .map(|results| Outcome::Search(matching::ranked(&track.identity, results))),
                Query::Select(id) => provider
                    .select(&track.identity, id, &contact)
                    .await
                    .map(|doc| Outcome::Selected(id, doc)),
            };
            let _ = sender
                .send(Completion {
                    generation: track.generation,
                    token,
                    result,
                })
                .await;
        }));
    }

    fn complete(&mut self, completion: Completion) {
        if !is_current(
            self.track.as_ref().map(|track| track.generation),
            self.token,
            &completion,
        ) {
            return;
        }
        let Some(track) = self.track.clone() else {
            return;
        };
        self.pending = None;
        match completion.result {
            Ok(Outcome::Lookup(Lookup::Match(document))) => {
                let document = Arc::new(document);
                self.cache.insert(document.clone(), None);
                self.loaded(document, "network");
            }
            Ok(Outcome::Lookup(Lookup::Review(candidates)) | Outcome::Search(candidates)) => {
                self.view.status = if candidates.is_empty() && self.document.is_none() {
                    "missing"
                } else if candidates.is_empty() {
                    "ready"
                } else {
                    "review"
                };
                self.view.candidates = candidates;
            }
            Ok(Outcome::Selected(id, document)) => {
                self.saved.choice = Some(id);
                self.saved.document = None;
                self.saved.corrupt = false;
                self.view.manual = true;
                let document = Arc::new(document);
                self.cache.insert(document.clone(), Some(id));
                self.loaded(document, "network");
                self.view.candidates.clear();
                if let Some(db) = &self.store {
                    if let Err(error) = db.save(&track.identity, &self.saved) {
                        self.view.error = Some(error);
                    }
                }
            }
            Err(error) => {
                if matches!(error, Error::Missing)
                    && self.saved.choice.is_none()
                    && self.view.status == "loading"
                    && self.view.candidates.is_empty()
                {
                    if let Some(db) = &self.store {
                        db.remember_missing(&track.identity);
                    }
                }
                self.view.status = if matches!(error, Error::Missing) {
                    "missing"
                } else {
                    "error"
                };
                self.view.error = Some(error.message().into());
            }
        }
    }

    fn edit(&mut self, generation: u64, edit: Edit) -> Result<(), String> {
        let track = self
            .track
            .as_ref()
            .filter(|track| track.generation == generation)
            .cloned()
            .ok_or("The active track changed. Retry for the new track.")?;
        match edit {
            Edit::Retry => self.reload(true),
            Edit::Search { query } => {
                let query = query.trim();
                if query.is_empty() || query.len() > 180 {
                    return Err("Enter up to 180 bytes of track and artist text".into());
                }
                if !self.settings.online {
                    return Err("Enable LRCLIB before searching".into());
                }
                self.view.candidates.clear();
                self.fetch(track, Query::Search(query.into()));
            }
            Edit::Select { id } => {
                if !self
                    .view
                    .candidates
                    .iter()
                    .any(|candidate| candidate.id == id)
                {
                    return Err("Choose a result for the current track".into());
                }
                if !self.settings.online {
                    return Err("Enable LRCLIB before selecting a result".into());
                }
                self.fetch(track, Query::Select(id));
            }
            Edit::Import { name, text } => {
                if name.len() > 512 || text.len() > model::MAX_TEXT {
                    return Err("Choose an LRC or UTF-8 TXT file no larger than 256 KiB".into());
                }
                let doc =
                    Document::new(track.identity.clone(), Source::Local, Confidence::Imported);
                let name = name.to_ascii_lowercase();
                let parsed = if name.ends_with(".lrc") {
                    parser::lrc(doc, &text)?
                } else if name.ends_with(".txt") {
                    parser::plain(doc, &text)?
                } else {
                    return Err("Only .lrc and .txt imports are supported".into());
                };
                let saved = Saved {
                    document: Some(parsed),
                    choice: None,
                    offset: self.saved.offset,
                    corrupt: false,
                };
                self.persist(&track, &saved)?;
                self.saved = saved;
                self.view.manual = true;
                self.reload(false);
            }
            Edit::Restore => {
                let saved = Saved {
                    offset: self.saved.offset,
                    ..Saved::default()
                };
                self.persist(&track, &saved)?;
                self.saved = saved;
                self.view.manual = false;
                self.reload(false);
            }
            Edit::Offset { milliseconds } => {
                let offset = milliseconds.clamp(-10_000, 10_000);
                let saved = Saved {
                    offset,
                    document: self.saved.document.clone(),
                    choice: self.saved.choice,
                    corrupt: self.saved.corrupt,
                };
                self.persist(&track, &saved)?;
                self.saved = saved;
                self.view.track_offset_ms = offset;
            }
        }
        Ok(())
    }

    fn persist(&self, track: &Track, saved: &Saved) -> Result<(), String> {
        self.store
            .as_ref()
            .ok_or("Local lyrics storage is unavailable")?
            .save(&track.identity, saved)
    }
}

fn database_path(app: &AppHandle) -> Option<PathBuf> {
    if cfg!(debug_assertions) {
        if let Some(path) = std::env::var_os("LYRICZ_LYRICS_DB") {
            return Some(path.into());
        }
    }
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|path| path.join("lyrics-v1.sqlite3"))
}

async fn serve(
    app: AppHandle,
    mut requests: mpsc::Receiver<Request>,
    mut tracks: watch::Receiver<Option<Track>>,
    shared: Arc<Mutex<Shared>>,
) {
    let store = database_path(&app).and_then(|path| {
        std::fs::create_dir_all(path.parent()?).ok()?;
        Store::open(Some(&path)).ok()
    });
    let provider = Lrclib::new().ok();
    let (result_tx, mut completions) = mpsc::channel(8);
    let view = View {
        status: "noTrack",
        cache: "idle",
        storage: if store.is_some() {
            "sqlite"
        } else {
            "unavailable"
        },
        capabilities: provider
            .as_ref()
            .map_or_else(Vec::new, |provider| provider.capabilities().to_vec()),
        ..View::default()
    };
    let mut engine = Engine {
        app,
        shared,
        view,
        track: None,
        settings: Settings::default(),
        store,
        provider,
        saved: Saved::default(),
        cache: SessionCache::default(),
        annotation_cache: AnnotationCache::default(),
        annotations: Arc::default(),
        document: None,
        next_document: 0,
        token: 0,
        pending: None,
        result_tx,
    };
    engine.track_changed(tracks.borrow_and_update().clone());
    engine.publish();
    loop {
        tokio::select! { biased;
            result = tracks.changed() => {
                if result.is_err() { break; }
                engine.track_changed(tracks.borrow_and_update().clone());
            }
            request = requests.recv() => match request {
                Some(Request::Settings(settings)) => {
                    let provider_changed = settings.online != engine.settings.online || settings.contact != engine.settings.contact;
                    let frequency_changed = engine.view.appearance.frequency != settings.appearance.frequency;
                    engine.view.appearance = settings.appearance.clone();
                    engine.view.global_offset_ms = settings.global_offset_ms;
                    engine.settings = settings;
                    if provider_changed { engine.reload(false); }
                    else if frequency_changed { engine.refresh_annotations(); }
                }
                Some(Request::Edit { generation, edit, reply }) => {
                    if !reply.is_closed() {
                        let result = engine.edit(generation, edit);
                        let _ = reply.send(result);
                    }
                }
                None => break,
            },
            completion = completions.recv() => {
                if let Some(completion) = completion { engine.complete(completion); }
            }
        }
        engine.publish();
    }
    engine.cancel();
}

#[tauri::command]
pub fn lyrics_state(lyrics: tauri::State<'_, Lyrics>) -> View {
    lyrics
        .shared
        .lock()
        .expect("lyrics state lock")
        .view
        .clone()
}

#[tauri::command]
pub fn lyrics_document(
    lyrics: tauri::State<'_, Lyrics>,
    id: u64,
    generation: u64,
) -> Result<Arc<Document>, String> {
    let state = lyrics.shared.lock().expect("lyrics state lock");
    if state.view.generation != Some(generation) || state.view.document_id != Some(id) {
        return Err("The active lyric document changed".into());
    }
    state
        .document
        .clone()
        .ok_or_else(|| "Lyrics unavailable".into())
}

#[tauri::command]
pub fn lyrics_annotations(
    lyrics: tauri::State<'_, Lyrics>,
    id: u64,
    generation: u64,
    revision: u64,
) -> Result<Arc<Vec<Annotation>>, String> {
    let state = lyrics.shared.lock().expect("lyrics state lock");
    if state.view.generation != Some(generation)
        || state.view.document_id != Some(id)
        || state.view.annotation_revision != revision
    {
        return Err("The lyric annotations changed".into());
    }
    Ok(state.annotations.clone())
}

#[tauri::command]
pub fn lyrics_settings(
    window: WebviewWindow,
    lyrics: tauri::State<'_, Lyrics>,
    mut settings: Settings,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Use Control Centre to edit lyrics settings".into());
    }
    settings.global_offset_ms = settings.global_offset_ms.clamp(-10_000, 10_000);
    settings.appearance.normalize();
    if settings.contact.len() > 200 {
        return Err("The provider contact is too long".into());
    }
    lyrics
        .tx
        .try_send(Request::Settings(settings))
        .map_err(|_| "Lyrics engine is busy or unavailable".into())
}

#[tauri::command]
pub async fn lyrics_edit(
    window: WebviewWindow,
    lyrics: tauri::State<'_, Lyrics>,
    generation: u64,
    edit: Edit,
) -> Result<(), String> {
    if window.label() != "main" {
        return Err("Use Control Centre to edit lyrics".into());
    }
    let (reply, receiver) = oneshot::channel();
    lyrics
        .tx
        .try_send(Request::Edit {
            generation,
            edit,
            reply,
        })
        .map_err(|_| "Lyrics engine is busy or unavailable")?;
    tokio::time::timeout(std::time::Duration::from_secs(3), receiver)
        .await
        .map_err(|_| "The lyrics engine did not respond")?
        .map_err(|_| "The lyrics engine stopped")?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provider_replies_cannot_replace_a_new_track_or_newer_manual_request() {
        let late = Completion {
            generation: 10,
            token: 8,
            result: Err(Error::Missing),
        };
        assert!(is_current(Some(10), 8, &late));
        assert!(!is_current(Some(11), 8, &late));
        assert!(!is_current(Some(10), 9, &late));
        assert!(!is_current(None, 8, &late));
    }
}
