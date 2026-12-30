use super::{
    matching,
    model::{Document, Identity, DOCUMENT_VERSION, MAX_LINES},
};
use rusqlite::{params, Connection};
use std::{
    collections::VecDeque,
    path::Path,
    sync::Arc,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

const MAX_SETTINGS: i64 = 256;
const MAX_NEGATIVE: i64 = 512;
const MAX_SAVED_BYTES: usize = 2 * 1024 * 1024;
const NEGATIVE_TTL: i64 = 15 * 60;

#[derive(Default)]
pub struct Saved {
    pub offset: i32,
    pub choice: Option<u64>,
    pub document: Option<Document>,
    pub corrupt: bool,
}

pub struct Store(Connection);

impl Store {
    pub fn open(path: Option<&Path>) -> rusqlite::Result<Self> {
        let connection = match path {
            Some(path) => Connection::open(path)?,
            None => Connection::open_in_memory()?,
        };
        connection.busy_timeout(Duration::from_millis(180))?;
        let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        if version == 0 {
            connection.execute_batch(
                "BEGIN;
                CREATE TABLE IF NOT EXISTS saved (
                    key TEXT NOT NULL, duration INTEGER NOT NULL, offset INTEGER NOT NULL,
                    choice INTEGER, document TEXT, PRIMARY KEY(key,duration)
                );
                CREATE TABLE IF NOT EXISTS negative (
                    key TEXT NOT NULL, duration INTEGER NOT NULL, checked INTEGER NOT NULL, PRIMARY KEY(key,duration)
                );
                PRAGMA user_version=1;
                COMMIT;"
            )?;
        } else if version != 1 {
            return Err(rusqlite::Error::InvalidQuery);
        }
        connection.execute_batch("PRAGMA max_page_count=16384;")?;
        Ok(Self(connection))
    }

    fn duration(track: &Identity) -> i64 {
        track.duration_ms.map_or(-1, |duration| duration as i64)
    }

    fn entry(&self, track: &Identity) -> rusqlite::Result<Option<(i64, Saved)>> {
        let key = matching::key(track);
        let duration = Self::duration(track);
        let mut statement = self.0.prepare_cached(
            "SELECT duration,offset,choice,document FROM saved WHERE key=?1 AND
             ((?2=-1) OR (duration=-1) OR abs(duration-?2)<=2500)
             ORDER BY CASE WHEN duration>=0 AND ?2>=0 THEN abs(duration-?2) ELSE 100000000 END LIMIT 2"
        )?;
        let mut rows = statement.query(params![key, duration])?;
        let Some(row) = rows.next()? else {
            return Ok(None);
        };
        let stored_duration: i64 = row.get(0)?;
        let offset = row.get::<_, i32>(1)?.clamp(-10_000, 10_000);
        let choice = row
            .get::<_, Option<i64>>(2)?
            .and_then(|id| u64::try_from(id).ok());
        let document: Option<String> = row.get(3)?;
        if (duration < 0 || stored_duration < 0) && rows.next()?.is_some() {
            return Ok(None);
        }
        let parsed = document
            .as_ref()
            .filter(|text| text.len() <= MAX_SAVED_BYTES)
            .and_then(|text| {
                serde_json::from_str::<Document>(text).ok().filter(|doc| {
                    doc.version == DOCUMENT_VERSION
                        && doc.lines.len() <= MAX_LINES
                        && matching::key(&doc.track) == key
                        && matching::duration_is_compatible(
                            doc.track.duration_ms,
                            track.duration_ms,
                        )
                })
            });
        Ok(Some((
            stored_duration,
            Saved {
                offset,
                choice,
                corrupt: document.is_some() && parsed.is_none(),
                document: parsed,
            },
        )))
    }

    pub fn load(&self, track: &Identity) -> rusqlite::Result<Saved> {
        Ok(self.entry(track)?.map(|(_, item)| item).unwrap_or_default())
    }

    pub fn save(&self, track: &Identity, saved: &Saved) -> Result<(), String> {
        let existing = self.entry(track).map_err(db_error)?;
        let key = matching::key(track);
        let duration = existing
            .as_ref()
            .map_or_else(|| Self::duration(track), |(duration, _)| *duration);
        if saved.offset == 0 && saved.choice.is_none() && saved.document.is_none() {
            self.0
                .execute(
                    "DELETE FROM saved WHERE key=?1 AND duration=?2",
                    params![key, duration],
                )
                .map_err(db_error)?;
            return Ok(());
        }
        if existing.is_none() {
            let count: i64 = self
                .0
                .query_row("SELECT count(*) FROM saved", [], |row| row.get(0))
                .map_err(db_error)?;
            if count >= MAX_SETTINGS {
                return Err(
                    "The local lyrics store is full. Remove an override before adding another."
                        .into(),
                );
            }
        }
        let text = saved
            .document
            .as_ref()
            .map(serde_json::to_string)
            .transpose()
            .map_err(|_| "Could not encode lyrics")?;
        if text
            .as_ref()
            .is_some_and(|text| text.len() > MAX_SAVED_BYTES)
        {
            return Err("Parsed lyrics exceed the local storage limit".into());
        }
        self.0.execute(
            "INSERT INTO saved VALUES(?1,?2,?3,?4,?5) ON CONFLICT(key,duration) DO UPDATE SET offset=excluded.offset,choice=excluded.choice,document=excluded.document",
            params![key, duration, saved.offset, saved.choice.and_then(|id| i64::try_from(id).ok()), text],
        ).map_err(db_error)?;
        Ok(())
    }

    pub fn recently_missing(&self, track: &Identity) -> bool {
        self.0.query_row("SELECT EXISTS(SELECT 1 FROM negative WHERE key=?1 AND abs(duration-?2)<=1000 AND checked>?3)",
            params![matching::key(track), Self::duration(track), now() - NEGATIVE_TTL], |row| row.get(0)).unwrap_or(false)
    }

    pub fn remember_missing(&self, track: &Identity) {
        let now = now();
        let _ = self.0.execute(
            "DELETE FROM negative WHERE checked<=?1",
            [now - NEGATIVE_TTL],
        );
        let _ = self.0.execute(
            "INSERT OR REPLACE INTO negative VALUES(?1,?2,?3)",
            params![matching::key(track), Self::duration(track), now],
        );
        let _ = self.0.execute("DELETE FROM negative WHERE rowid NOT IN (SELECT rowid FROM negative ORDER BY checked DESC,rowid DESC LIMIT ?1)", [MAX_NEGATIVE]);
    }
}

pub fn db_error(_: rusqlite::Error) -> String {
    "The local lyrics store could not be accessed".into()
}

fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}

struct Record {
    key: String,
    choice: Option<u64>,
    document: Arc<Document>,
    added: Instant,
}

#[derive(Default)]
pub struct SessionCache(VecDeque<Record>);
impl SessionCache {
    pub fn get(&mut self, track: &Identity, choice: Option<u64>) -> Option<Arc<Document>> {
        let key = matching::key(track);
        let index = self.0.iter().position(|entry| {
            entry.key == key
                && entry.choice == choice
                && matching::duration_is_compatible(
                    entry.document.track.duration_ms,
                    track.duration_ms,
                )
                && entry.added.elapsed() < Duration::from_secs(2 * 3600)
        })?;
        let record = self.0.remove(index)?;
        let document = record.document.clone();
        self.0.push_back(record);
        Some(document)
    }
    pub fn insert(&mut self, document: Arc<Document>, choice: Option<u64>) {
        let key = matching::key(&document.track);
        self.0.retain(|entry| {
            entry.key != key
                || entry.choice != choice
                || !matching::duration_is_compatible(
                    entry.document.track.duration_ms,
                    document.track.duration_ms,
                )
        });
        self.0.push_back(Record {
            key,
            choice,
            document,
            added: Instant::now(),
        });
        if self.0.len() > 16 {
            self.0.pop_front();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lyrics::model::{Confidence, Source};
    fn track() -> Identity {
        Identity {
            title: "Fixture".into(),
            artist: "Lyricz".into(),
            album: "Test".into(),
            duration_ms: Some(1500),
        }
    }

    #[test]
    fn imports_and_offsets_are_independent_and_can_restore_auto_lookup() {
        let db = Store::open(None).unwrap();
        let track = track();
        let doc = Document::new(track.clone(), Source::Local, Confidence::Imported);
        let mut prefs = Saved {
            offset: -240,
            choice: None,
            document: Some(doc.clone()),
            corrupt: false,
        };
        db.save(&track, &prefs).unwrap();
        assert_eq!(db.load(&track).unwrap().document, Some(doc));
        prefs.document = None;
        db.save(&track, &prefs).unwrap();
        let restored = db.load(&track).unwrap();
        assert!(restored.document.is_none());
        assert_eq!(restored.offset, -240);
        assert_eq!(
            db.load(&Identity {
                duration_ms: Some(9900),
                ..track
            })
            .unwrap()
            .offset,
            0
        );
    }

    #[test]
    fn negative_entries_expire_and_corrupt_payloads_recover() {
        let db = Store::open(None).unwrap();
        let track = track();
        db.remember_missing(&track);
        assert!(db.recently_missing(&track));
        db.0.execute("UPDATE negative SET checked=0", []).unwrap();
        assert!(!db.recently_missing(&track));
        db.0.execute(
            "INSERT INTO saved VALUES(?1,1500,900,NULL,'{broken')",
            [matching::key(&track)],
        )
        .unwrap();
        let invalid = db.load(&track).unwrap();
        assert!(invalid.document.is_none() && invalid.corrupt);
        assert_eq!(invalid.offset, 900);
    }

    #[test]
    fn session_cache_is_bounded_and_does_not_confuse_manual_with_auto() {
        let mut cache = SessionCache::default();
        for i in 0..17 {
            let track = Identity {
                title: i.to_string(),
                ..track()
            };
            cache.insert(
                Arc::new(Document::new(track, Source::Lrclib, Confidence::Exact)),
                None,
            );
        }
        assert!(cache
            .get(
                &Identity {
                    title: "0".into(),
                    ..track()
                },
                None
            )
            .is_none());
        assert!(cache
            .get(
                &Identity {
                    title: "16".into(),
                    ..track()
                },
                Some(1)
            )
            .is_none());
        assert!(cache
            .get(
                &Identity {
                    title: "16".into(),
                    ..track()
                },
                None
            )
            .is_some());
    }
}
