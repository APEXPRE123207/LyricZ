use super::{
    matching::{self, Candidate},
    model::*,
    parser,
};
use serde::Deserialize;
use std::{sync::Arc, time::Duration};
use tokio::{sync::Mutex, time::Instant};

const BASE: &str = "https://lrclib.net";
const MAX_RESPONSE: usize = 768 * 1024;
const INTERVAL: Duration = Duration::from_secs(2);

#[derive(Debug)]
pub enum Error {
    Missing,
    Unavailable,
    Timeout,
    Cooldown,
    Invalid,
    Unconfigured,
}

impl Error {
    pub fn message(&self) -> &'static str {
        match self {
            Self::Missing => "LRCLIB found no lyrics for this recording",
            Self::Unavailable => "LRCLIB is temporarily unavailable or offline",
            Self::Timeout => "LRCLIB request timed out",
            Self::Cooldown => "LRCLIB is rate-limited. Wait before retrying.",
            Self::Invalid => "LRCLIB returned an unsupported or malformed response",
            Self::Unconfigured => "Set a project homepage or contact email before enabling LRCLIB",
        }
    }
}

pub enum Lookup {
    Match(Document),
    Review(Vec<Candidate>),
}

pub trait Provider {
    fn identity(&self) -> Source;
    fn capabilities(&self) -> [Timing; 3];
    async fn lookup(&self, track: &Identity, contact: &str) -> Result<Lookup, Error>;
    async fn search(&self, query: &str, contact: &str) -> Result<Vec<Candidate>, Error>;
    async fn select(&self, track: &Identity, id: u64, contact: &str) -> Result<Document, Error>;
}

#[derive(Clone)]
pub struct Lrclib {
    client: reqwest::Client,
    next: Arc<Mutex<Instant>>,
}

impl Lrclib {
    pub fn new() -> Result<Self, Error> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(8))
            .connect_timeout(Duration::from_secs(4))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|_| Error::Unavailable)?;
        Ok(Self {
            client,
            next: Arc::new(Mutex::new(Instant::now())),
        })
    }

    async fn get<T: serde::de::DeserializeOwned>(
        &self,
        path: &str,
        params: &[(&str, &str)],
        contact: &str,
    ) -> Result<T, Error> {
        let mut next = self.next.lock().await;
        let now = Instant::now();
        let delay = next.saturating_duration_since(now);
        if delay > INTERVAL {
            return Err(Error::Cooldown);
        }
        tokio::time::sleep_until(*next).await;
        *next = Instant::now() + INTERVAL;
        let contact = valid_contact(contact).ok_or(Error::Unconfigured)?;
        let user_agent = format!("Lyricz/{} ({contact})", env!("CARGO_PKG_VERSION"));
        let mut response = self
            .client
            .get(format!("{BASE}{path}"))
            .query(params)
            .header(reqwest::header::USER_AGENT, user_agent)
            .header(reqwest::header::ACCEPT, "application/json")
            .send()
            .await
            .map_err(request_error)?;
        match response.status().as_u16() {
            200 => {}
            404 => return Err(Error::Missing),
            code @ (429 | 503) => {
                let wait = response
                    .headers()
                    .get(reqwest::header::RETRY_AFTER)
                    .and_then(|header| header.to_str().ok())
                    .and_then(|header| header.parse::<u64>().ok())
                    .unwrap_or(if code == 429 { 60 } else { 5 });
                *next = Instant::now()
                    .checked_add(Duration::from_secs(wait.saturating_add(1)))
                    .unwrap_or(*next);
                return Err(if code == 429 {
                    Error::Cooldown
                } else {
                    Error::Unavailable
                });
            }
            500..=599 => return Err(Error::Unavailable),
            _ => return Err(Error::Invalid),
        }
        if !response
            .headers()
            .get(reqwest::header::CONTENT_TYPE)
            .and_then(|value| value.to_str().ok())
            .is_some_and(|value| value.to_ascii_lowercase().starts_with("application/json"))
            || response
                .content_length()
                .is_some_and(|length| length > MAX_RESPONSE as u64)
        {
            return Err(Error::Invalid);
        }
        let mut bytes = Vec::new();
        while let Some(chunk) = response.chunk().await.map_err(request_error)? {
            if bytes.len().saturating_add(chunk.len()) > MAX_RESPONSE {
                return Err(Error::Invalid);
            }
            bytes.extend_from_slice(&chunk);
        }
        serde_json::from_slice(&bytes).map_err(|_| Error::Invalid)
    }
}

fn request_error(error: reqwest::Error) -> Error {
    if error.is_timeout() {
        Error::Timeout
    } else {
        Error::Unavailable
    }
}

pub fn valid_contact(contact: &str) -> Option<&str> {
    let contact = contact.trim();
    if contact.is_empty()
        || contact.len() > 200
        || !contact
            .bytes()
            .all(|byte| byte.is_ascii_graphic() && !matches!(byte, b'(' | b')'))
    {
        return None;
    }
    if let Ok(url) = reqwest::Url::parse(contact) {
        return (matches!(url.scheme(), "https" | "http")
            && url.host_str().is_some()
            && url.username().is_empty()
            && url.password().is_none())
        .then_some(contact);
    }
    let (name, domain) = contact.split_once('@')?;
    (!name.is_empty() && domain.contains('.') && !domain.contains('@')).then_some(contact)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Record {
    #[serde(flatten)]
    summary: Candidate,
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
    lyricsfile: Option<String>,
}

impl Record {
    fn into_document(self, track: &Identity, confidence: Confidence) -> Result<Document, Error> {
        let mut doc = Document::new(track.clone(), Source::Lrclib, confidence);
        doc.provider_id = Some(self.summary.id);
        if self.summary.instrumental {
            doc.format = Format::Instrumental;
            return Ok(doc);
        }
        if let Some(text) = self.lyricsfile.as_deref() {
            if let Ok(parsed) = parser::lyricsfile(doc.clone(), text) {
                if parsed.timing != Timing::None || self.synced_lyrics.is_none() {
                    return Ok(parsed);
                }
            }
        }
        if let Some(text) = self.synced_lyrics.as_deref() {
            if let Ok(parsed) = parser::lrc(doc.clone(), text) {
                return Ok(parsed);
            }
        }
        if let Some(text) = self.plain_lyrics.as_deref() {
            if let Ok(parsed) = parser::plain(doc, text) {
                return Ok(parsed);
            }
        }
        Err(Error::Invalid)
    }
}

impl Provider for Lrclib {
    fn identity(&self) -> Source {
        Source::Lrclib
    }
    fn capabilities(&self) -> [Timing; 3] {
        [Timing::None, Timing::Line, Timing::Word]
    }

    async fn lookup(&self, track: &Identity, contact: &str) -> Result<Lookup, Error> {
        if track.title.trim().is_empty() || track.artist.trim().is_empty() {
            return Err(Error::Missing);
        }
        // A full signature is sufficient for exact lookup. Otherwise resolve metadata first.
        if let Some(ms) = track
            .duration_ms
            .filter(|ms| (1000..=3_600_000).contains(ms) && !track.album.trim().is_empty())
        {
            let duration = format!("{:.3}", ms as f64 / 1000.0);
            match self
                .get::<Record>(
                    "/api/get",
                    &[
                        ("track_name", &track.title),
                        ("artist_name", &track.artist),
                        ("album_name", &track.album),
                        ("duration", &duration),
                    ],
                    contact,
                )
                .await
            {
                Ok(record) if matching::exact(track, &record.summary) => {
                    return record
                        .into_document(track, Confidence::Exact)
                        .map(Lookup::Match)
                }
                Ok(_) | Err(Error::Missing) => {}
                Err(error) => return Err(error),
            }
        }
        let mut results: Vec<Candidate> = self
            .get(
                "/api/v2/search",
                &[("track_name", &track.title), ("artist_name", &track.artist)],
                contact,
            )
            .await?;
        // Some player metadata only matches LRCLIB's combined search.
        if results.is_empty() {
            let query = format!("{} {}", track.artist.trim(), track.title.trim());
            results = self.search(&query, contact).await?;
        }
        if results.is_empty() {
            return Err(Error::Missing);
        }
        let mut exact = results
            .iter()
            .filter(|candidate| matching::exact(track, candidate));
        if let Some(candidate) = exact.next() {
            if exact.next().is_none() {
                let record: Record = self
                    .get(&format!("/api/get/{}", candidate.id), &[], contact)
                    .await?;
                if record.summary.id == candidate.id && matching::exact(track, &record.summary) {
                    return record
                        .into_document(track, Confidence::Exact)
                        .map(Lookup::Match);
                }
            }
        }
        Ok(Lookup::Review(matching::ranked(track, results)))
    }

    async fn search(&self, query: &str, contact: &str) -> Result<Vec<Candidate>, Error> {
        self.get("/api/v2/search", &[("q", query)], contact).await
    }

    async fn select(&self, track: &Identity, id: u64, contact: &str) -> Result<Document, Error> {
        let record: Record = self.get(&format!("/api/get/{id}"), &[], contact).await?;
        if record.summary.id != id {
            return Err(Error::Invalid);
        }
        record.into_document(track, Confidence::Manual)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[tokio::test(flavor = "current_thread")]
    async fn interrupted_connection_reports_unavailable() {
        // A loopback peer accepts the test request then closes before responding.
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let peer = std::thread::spawn(move || {
            drop(listener.accept().unwrap());
        });
        let result = reqwest::Client::builder()
            .no_proxy()
            .timeout(Duration::from_secs(3))
            .build()
            .unwrap()
            .get(format!("http://{address}/fixture"))
            .send()
            .await;
        peer.join().unwrap();
        assert!(matches!(
            request_error(result.unwrap_err()),
            Error::Unavailable
        ));
    }
    fn track() -> Identity {
        Identity {
            title: "Fixture".into(),
            artist: "Lyricz".into(),
            album: "".into(),
            duration_ms: None,
        }
    }

    #[test]
    fn broken_optional_yaml_falls_back_to_lrc_or_plain() {
        for (lrc, expected) in [
            (Some("[00:03.40] A field of stars"), Timing::Line),
            (None, Timing::None),
        ] {
            let input = serde_json::json!({"id":3,"trackName":"Fixture","artistName":"Lyricz","duration":30.0,"instrumental":false,"lyricsfile":"version: nope","syncedLyrics":lrc,"plainLyrics":"A field of stars"});
            let record: Record = serde_json::from_value(input).unwrap();
            let parsed = record.into_document(&track(), Confidence::Exact).unwrap();
            assert_eq!(parsed.timing, expected);
        }
    }

    #[test]
    fn provider_flag_does_not_fabricate_word_timestamps() {
        let record: Record = serde_json::from_value(serde_json::json!({"id":1,"trackName":"Fixture","artistName":"Lyricz","hasWordSync":true,"syncedLyrics":"[00:01.20] One cue"})).unwrap();
        assert_eq!(
            record
                .into_document(&track(), Confidence::Exact)
                .unwrap()
                .timing,
            Timing::Line
        );
    }

    #[test]
    fn instrumental_records_remain_explicit() {
        let record: Record = serde_json::from_value(serde_json::json!({"id":1,"trackName":"Fixture","artistName":"Lyricz","instrumental":true})).unwrap();
        assert_eq!(
            record
                .into_document(&track(), Confidence::Exact)
                .unwrap()
                .format,
            Format::Instrumental
        );
    }
}
