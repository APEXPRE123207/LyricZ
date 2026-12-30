use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub const DOCUMENT_VERSION: u8 = 1;
pub const MAX_TEXT: usize = 256 * 1024;
pub const MAX_LINES: usize = 3000;
pub const MAX_TOKENS: usize = 24_000;
pub const MAX_TIME: u64 = 24 * 60 * 60 * 1000;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration_ms: Option<u64>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Track {
    pub generation: u64,
    pub identity: Identity,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Source {
    Lrclib,
    Local,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Format {
    Plain,
    Lrc,
    EnhancedLrc,
    Lyricsfile,
    Instrumental,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Timing {
    #[default]
    None,
    Line,
    Word,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Confidence {
    Exact,
    Manual,
    Imported,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Token {
    pub id: usize,
    pub text: String,
    pub start_ms: Option<u64>,
    pub end_ms: Option<u64>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    pub id: usize,
    pub text: String,
    pub start_ms: Option<u64>,
    pub end_ms: Option<u64>,
    pub gap: bool,
    pub tokens: Vec<Token>,
}

/// Endpoints identify inclusive source tokens. Decorations do not alter timing.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Annotation {
    pub kind: AnnotationKind,
    pub line_id: usize,
    pub first_token: usize,
    pub last_token: usize,
    pub value: String,
    #[serde(default)]
    pub id: Option<String>,
    #[serde(default)]
    pub after_utf16: Option<usize>,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub label: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AnnotationKind {
    Emoji,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Document {
    pub version: u8,
    pub track: Identity,
    pub source: Source,
    pub provider_id: Option<u64>,
    pub format: Format,
    pub timing: Timing,
    pub confidence: Confidence,
    pub original: String,
    pub metadata: BTreeMap<String, String>,
    pub file_offset_ms: i64,
    pub lines: Vec<Line>,
    pub annotations: Vec<Annotation>,
}

impl Document {
    pub fn new(track: Identity, source: Source, confidence: Confidence) -> Self {
        Self {
            version: DOCUMENT_VERSION,
            track,
            source,
            provider_id: None,
            format: Format::Plain,
            timing: Timing::None,
            confidence,
            original: String::new(),
            metadata: BTreeMap::new(),
            file_offset_ms: 0,
            lines: Vec::new(),
            annotations: Vec::new(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn phrase_annotations_round_trip_without_touching_source_text_or_time() {
        let mut doc = Document::new(
            Identity {
                title: "Fixture".into(),
                artist: "Lyricz".into(),
                album: "".into(),
                duration_ms: None,
            },
            Source::Local,
            Confidence::Imported,
        );
        doc.original = "Quiet harbor".into();
        doc.lines.push(Line {
            id: 0,
            text: doc.original.clone(),
            start_ms: Some(1000),
            end_ms: None,
            gap: false,
            tokens: vec![
                Token {
                    id: 0,
                    text: "Quiet ".into(),
                    start_ms: Some(1000),
                    end_ms: Some(1300),
                },
                Token {
                    id: 1,
                    text: "harbor".into(),
                    start_ms: Some(1300),
                    end_ms: None,
                },
            ],
        });
        let original = doc.clone();
        doc.annotations.push(Annotation {
            kind: AnnotationKind::Emoji,
            line_id: 0,
            first_token: 0,
            last_token: 1,
            value: "⚓".into(),
            id: None,
            after_utf16: None,
            category: None,
            label: None,
        });
        let decoded: Document =
            serde_json::from_str(&serde_json::to_string(&doc).unwrap()).unwrap();
        assert_eq!(decoded.lines, original.lines);
        assert_eq!(decoded.original, original.original);
        assert_eq!(decoded.annotations[0].last_token, 1);
    }
}
