use super::model::Identity;
use serde::{Deserialize, Serialize};
use unicode_normalization::UnicodeNormalization;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Candidate {
    pub id: u64,
    pub track_name: String,
    pub artist_name: String,
    #[serde(default)]
    pub album_name: String,
    #[serde(default, deserialize_with = "duration_seconds")]
    pub duration: Option<u64>,
    #[serde(default)]
    pub instrumental: bool,
    #[serde(default)]
    pub has_word_sync: bool,
    #[serde(default)]
    pub has_synced_lyrics: bool,
}

fn duration_seconds<'de, D: serde::Deserializer<'de>>(de: D) -> Result<Option<u64>, D::Error> {
    Ok(Option::<f64>::deserialize(de)?
        .filter(|n| n.is_finite() && *n >= 0.0 && *n < 86_400.0)
        .map(|n| n.round() as u64))
}

pub fn normalize(value: &str) -> String {
    let mut result = String::new();
    let mut space = false;
    for letter in value.nfkc().flat_map(char::to_lowercase) {
        if letter.is_alphanumeric() || unicode_normalization::char::is_combining_mark(letter) {
            if space && !result.is_empty() {
                result.push(' ');
            }
            space = false;
            result.push(letter);
        } else if !matches!(letter, '\'' | '’') {
            space = true;
        }
    }
    result
}

fn artist_core(value: &str) -> String {
    let normalized = normalize(value);
    for separator in [" feat ", " featuring ", " ft ", " with "] {
        if let Some((first, _)) = normalized.split_once(separator) {
            return first.into();
        }
    }
    let first = value
        .split_once(['&', ';', '/', ','])
        .map_or(value, |(first, _)| first);
    normalize(first)
}

fn title_core(title: &str) -> String {
    let normalized = normalize(title);
    for separator in [
        " feat ",
        " featuring ",
        " ft ",
        " live ",
        " remastered ",
        " clean ",
        " explicit ",
    ] {
        if let Some((first, _)) = normalized.split_once(separator) {
            return first.into();
        }
    }
    normalized
}

pub fn key(track: &Identity) -> String {
    serde_json::to_string(&[
        normalize(&track.title),
        normalize(&track.artist),
        normalize(&track.album),
    ])
    .expect("string array serialization")
}

pub fn duration_is_compatible(left: Option<u64>, right: Option<u64>) -> bool {
    left.zip(right)
        .is_none_or(|(left, right)| left.abs_diff(right) <= 2500)
}

pub fn exact(track: &Identity, candidate: &Candidate) -> bool {
    let in_range = track
        .duration_ms
        .zip(candidate.duration)
        .is_some_and(|(left, right)| left.abs_diff(right.saturating_mul(1000)) <= 2500);
    let album = normalize(&track.album);
    let other_album = normalize(&candidate.album_name);
    in_range
        && !track.title.trim().is_empty()
        && !track.artist.trim().is_empty()
        && normalize(&track.title) == normalize(&candidate.track_name)
        && normalize(&track.artist) == normalize(&candidate.artist_name)
        && (album.is_empty() || other_album.is_empty() || album == other_album)
}

pub fn ranked(track: &Identity, mut candidates: Vec<Candidate>) -> Vec<Candidate> {
    let title = normalize(&track.title);
    let artist = normalize(&track.artist);
    let album = normalize(&track.album);
    candidates.sort_by_key(|candidate| {
        std::cmp::Reverse((
            exact(track, candidate),
            title == normalize(&candidate.track_name),
            artist == normalize(&candidate.artist_name),
            title_core(&track.title) == title_core(&candidate.track_name),
            artist_core(&track.artist) == artist_core(&candidate.artist_name),
            !album.is_empty() && album == normalize(&candidate.album_name),
            track
                .duration_ms
                .zip(candidate.duration)
                .is_some_and(|(a, b)| a.abs_diff(b.saturating_mul(1000)) <= 2500),
        ))
    });
    candidates.truncate(12);
    candidates
}

#[cfg(test)]
mod tests {
    use super::*;
    fn identity() -> Identity {
        Identity {
            title: "Ｍidnight — Café".into(),
            artist: "Aria, North".into(),
            album: "Street".into(),
            duration_ms: Some(120_000),
        }
    }
    fn result() -> Candidate {
        Candidate {
            id: 1,
            track_name: "Midnight Café".into(),
            artist_name: "Aria & North".into(),
            album_name: "Street".into(),
            duration: Some(121),
            instrumental: false,
            has_word_sync: false,
            has_synced_lyrics: true,
        }
    }
    #[test]
    fn normalizes_unicode_and_credit_separators() {
        assert_eq!(normalize("Ｃafe\u{301} — 夜’s"), "café 夜s");
        assert!(exact(&identity(), &result()));
    }
    #[test]
    fn uncertain_versions_credit_and_duration_do_not_auto_match() {
        let track = identity();
        let candidate = result();
        for title in [
            "Midnight Café (Live)",
            "Midnight Café (Remastered)",
            "Midnight Café (Clean)",
            "Midnight Café feat. Eli",
        ] {
            assert!(!exact(
                &track,
                &Candidate {
                    track_name: title.into(),
                    ..candidate.clone()
                }
            ));
        }
        assert!(!exact(
            &track,
            &Candidate {
                duration: Some(134),
                ..candidate.clone()
            }
        ));
        assert!(!exact(
            &track,
            &Candidate {
                album_name: "Another record".into(),
                ..candidate.clone()
            }
        ));
        assert!(!exact(
            &Identity {
                duration_ms: None,
                ..track.clone()
            },
            &candidate
        ));
        assert!(exact(
            &Identity {
                album: String::new(),
                ..track
            },
            &candidate
        ));
    }
}
