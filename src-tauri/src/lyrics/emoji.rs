use super::model::{Annotation, AnnotationKind, Document, Line};
use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, HashSet, VecDeque},
    sync::{Arc, OnceLock, Weak},
};
use unicode_normalization::UnicodeNormalization;
use unicode_segmentation::UnicodeSegmentation;

const MAX_ANNOTATIONS: usize = 512;
const MAX_CACHE_ENTRIES: usize = 12;
const MAX_PHRASE: usize = 4;

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Frequency {
    #[default]
    Off,
    Low,
    Medium,
    High,
    Every,
}

#[derive(Deserialize)]
struct Data {
    entries: Vec<Entry>,
}

#[derive(Deserialize)]
struct Entry {
    emoji: String,
    name: String,
    category: String,
    keywords: Vec<Keyword>,
}

#[derive(Deserialize)]
struct Keyword {
    term: String,
    cldr: bool,
}

struct Candidate {
    emoji: String,
    name: String,
    category: String,
    cldr: bool,
}

fn index() -> &'static HashMap<String, Vec<Candidate>> {
    static INDEX: OnceLock<HashMap<String, Vec<Candidate>>> = OnceLock::new();
    INDEX.get_or_init(|| {
        let mut index = HashMap::<String, Vec<Candidate>>::new();
        let Ok(data) = serde_json::from_str::<Data>(include_str!("../../data/emoji-en.json"))
        else {
            return index;
        };
        for entry in data.entries {
            if entry.emoji.graphemes(true).count() != 1 {
                continue;
            }
            for keyword in entry.keywords {
                index.entry(keyword.term).or_default().push(Candidate {
                    emoji: entry.emoji.clone(),
                    name: entry.name.clone(),
                    category: entry.category.clone(),
                    cldr: keyword.cldr,
                });
            }
        }
        index
    })
}

struct Word {
    start: usize,
    end: usize,
    key: String,
}

fn words(text: &str) -> Vec<Word> {
    text.unicode_word_indices()
        .map(|(start, value)| Word {
            start,
            end: start + value.len(),
            key: value.nfkc().flat_map(char::to_lowercase).collect(),
        })
        .collect()
}

fn stem(word: &str) -> Option<String> {
    if word.len() < 5 || !word.is_ascii() || word.ends_with("ss") {
        return None;
    }
    if let Some(base) = word.strip_suffix("ies") {
        return Some(format!("{base}y"));
    }
    word.strip_suffix('s').map(str::to_owned)
}

fn nearby(words: &[Word], start: usize, length: usize, candidates: &[&str]) -> bool {
    let end = (start + length + 4).min(words.len());
    words[start.saturating_sub(4)..start]
        .iter()
        .chain(&words[start + length..end])
        .any(|word| {
            candidates.contains(&word.key.as_str())
                || stem(&word.key).is_some_and(|base| candidates.contains(&base.as_str()))
        })
}

fn relevant(phrase: &str, words: &[Word], start: usize, width: usize) -> bool {
    match phrase {
        "moon" => !nearby(words, start, width, &["honeymoon", "overjoyed"]),
        "apple" => !nearby(
            words,
            start,
            width,
            &["iphone", "mac", "computer", "company", "stock"],
        ),
        "orange" => nearby(
            words,
            start,
            width,
            &["fruit", "juice", "peel", "tree", "eat", "sweet", "slice"],
        ),
        "rose" => nearby(
            words,
            start,
            width,
            &[
                "red", "petal", "garden", "flower", "bloom", "thorn", "bouquet",
            ],
        ),
        "seal" => nearby(
            words,
            start,
            width,
            &["ocean", "beach", "swim", "sea", "animal"],
        ),
        "key" | "lock" => nearby(
            words,
            start,
            width,
            &["door", "open", "house", "lock", "unlock", "key"],
        ),
        "wave" => nearby(
            words,
            start,
            width,
            &["ocean", "sea", "shore", "tide", "water", "surf"],
        ),
        "ship" => nearby(
            words,
            start,
            width,
            &["ocean", "sail", "sea", "anchor", "harbor", "deck", "shore"],
        ),
        "bridge" => nearby(
            words,
            start,
            width,
            &["river", "cross", "over", "water", "road"],
        ),
        "plane" => nearby(
            words,
            start,
            width,
            &["flight", "fly", "airport", "air", "sky"],
        ),
        "train" => nearby(
            words,
            start,
            width,
            &["station", "rail", "railway", "track", "ride", "aboard"],
        ),
        "tear" => nearby(
            words,
            start,
            width,
            &["eye", "cry", "crying", "fall", "cheek", "drop", "sad"],
        ),
        "wind" => !nearby(words, start, width, &["up", "clock", "watch", "windup"]),
        "heart" => !nearby(
            words,
            start,
            width,
            &["attack", "cardiac", "surgery", "hospital"],
        ),
        "fire" | "burning" => !nearby(
            words,
            start,
            width,
            &[
                "firearm", "gun", "shot", "shoot", "bullet", "boss", "fired", "job",
            ],
        ),
        "leaves" => nearby(
            words,
            start,
            width,
            &[
                "tree", "fallen", "autumn", "branch", "leaf", "green", "wind",
            ],
        ),
        "star" => {
            !nearby(
                words,
                start,
                width,
                &["movie", "film", "celebrity", "actor", "famous", "hollywood"],
            ) && (words[start].key == "stars"
                || nearby(
                    words,
                    start,
                    width,
                    &[
                        "sky",
                        "night",
                        "shine",
                        "starlight",
                        "moon",
                        "space",
                        "above",
                    ],
                ))
        }
        _ => true,
    }
}

fn preference(candidate: &Candidate, words: &[Word], start: usize, width: usize) -> i32 {
    match candidate.emoji.as_str() {
        "☔" if nearby(words, start, width, &["umbrella", "shelter", "cover"]) => 20,
        "🌧️" if nearby(words, start, width, &["cloud", "sky", "storm", "pouring"]) => 16,
        "🌟" if nearby(
            words,
            start,
            width,
            &["bright", "shining", "brightest", "glow"],
        ) =>
        {
            15
        }
        "💕" if nearby(words, start, width, &["together", "affection", "close"]) => 14,
        _ => 0,
    }
}

fn tie(line: usize, offset: usize, glyph: &str) -> u64 {
    // Stable ordering only. This value has no security or identity purpose.
    glyph.bytes().fold(
        (line as u64 + 1).wrapping_mul(16777619) ^ offset as u64,
        |value, byte| value.wrapping_mul(16777619) ^ u64::from(byte),
    )
}

struct Match<'a> {
    start: usize,
    end: usize,
    term: String,
    candidate: &'a Candidate,
    score: i32,
}

fn phrase_matches(line: &Line) -> (usize, Vec<Match<'static>>) {
    let word_list = words(&line.text);
    let mut found = Vec::new();
    let mut at = 0;
    while at < word_list.len() {
        let word = &word_list[at];
        let mut picked = None;
        for width in (1..=MAX_PHRASE.min(word_list.len() - at)).rev() {
            let window = &word_list[at..at + width];
            if !window.windows(2).all(|pair| {
                line.text[pair[0].end..pair[1].start]
                    .chars()
                    .all(|c| c.is_whitespace() || matches!(c, '-' | '‐' | '‑'))
            }) {
                continue;
            }
            let exact = window
                .iter()
                .map(|word| word.key.as_str())
                .collect::<Vec<_>>()
                .join(" ");
            let end = window[width - 1].end;
            let exact = match exact.as_str() {
                "street light" | "street lights" | "porch light" | "switch on the light" => {
                    "light bulb".to_string()
                }
                "drops of water" | "drop of water" => "water drop".to_string(),
                "lunar glow" => "moonlight".to_string(),
                _ => exact,
            };
            let (term, variant) = if index().contains_key(&exact) {
                (exact, false)
            } else {
                let Some(base) = stem(&window[width - 1].key) else {
                    continue;
                };
                let variant = window[..width - 1]
                    .iter()
                    .map(|word| word.key.as_str())
                    .chain(std::iter::once(base.as_str()))
                    .collect::<Vec<_>>()
                    .join(" ");
                (variant, true)
            };
            let Some(options) = index().get(&term) else {
                continue;
            };
            if !relevant(&term, &word_list, at, width) {
                continue;
            }
            let score = |candidate: &Candidate| {
                76 + i32::from(candidate.cldr) * 7
                    + (width as i32 - 1) * 24
                    + preference(candidate, &word_list, at, width)
                    - i32::from(variant) * 3
            };
            if let Some(candidate) = options.iter().max_by_key(|candidate| {
                (score(candidate), tie(line.id, word.start, &candidate.emoji))
            }) {
                picked = Some((
                    Match {
                        start: word.start,
                        end,
                        candidate,
                        score: score(candidate),
                        term,
                    },
                    width,
                ));
                break;
            }
        }
        if let Some((item, width)) = picked {
            found.push(item);
            at += width;
        } else {
            at += 1;
        }
    }
    (word_list.len(), found)
}

fn annotation(line: &Line, found: &Match<'_>) -> Option<Annotation> {
    let mut cursor = 0;
    let mut first = None;
    for token in &line.tokens {
        let finish = cursor + token.text.len();
        if cursor <= found.start && found.start < finish {
            first = Some(token.id);
        }
        if cursor < found.end && found.end <= finish {
            let first = first?;
            return Some(Annotation {
                kind: AnnotationKind::Emoji,
                line_id: line.id,
                first_token: first,
                last_token: token.id,
                value: found.candidate.emoji.clone(),
                id: Some(format!("{}:{}:{}", line.id, found.start, found.end)),
                after_utf16: Some(line.text[..found.end].encode_utf16().count()),
                category: Some(found.candidate.category.clone()),
                label: Some(found.candidate.name.clone()),
            });
        }
        cursor = finish;
    }
    None
}

pub fn annotate(document: &Document, frequency: Frequency) -> Vec<Annotation> {
    if frequency == Frequency::Off {
        return Vec::new();
    }
    let mut result = Vec::new();
    let mut last = HashMap::<&str, usize>::new();
    let mut last_terms = HashMap::<String, usize>::new();
    let mut eligible_lines = 0_usize;
    for (order, line) in document
        .lines
        .iter()
        .enumerate()
        .filter(|(_, line)| !line.gap && !line.tokens.is_empty())
    {
        if line
            .tokens
            .iter()
            .map(|token| token.text.as_str())
            .collect::<String>()
            != line.text
        {
            continue;
        }
        let (words, mut found) = phrase_matches(line);
        let threshold = if frequency == Frequency::Low { 80 } else { 73 };
        found.retain(|item| item.score >= threshold);
        if frequency == Frequency::Every {
            // The visual styles use the icon as part of the word itself.
            // Keep repeated matches in reading order within a bounded payload.
            result.extend(
                found
                    .iter()
                    .take(32)
                    .filter_map(|item| annotation(line, item)),
            );
            if result.len() >= 4096 {
                result.truncate(4096);
                break;
            }
            continue;
        }
        if found.is_empty() {
            continue;
        }
        let eligible = eligible_lines;
        eligible_lines += 1;
        if frequency == Frequency::Low && !eligible.is_multiple_of(3) {
            continue;
        }
        let spacing = match frequency {
            Frequency::Low => 6,
            Frequency::Medium => 2,
            Frequency::High => 1,
            Frequency::Off | Frequency::Every => 0,
        };
        let limit = if frequency == Frequency::High {
            (words / 3).clamp(1, 3)
        } else {
            1
        };
        found.sort_by_key(|item| (std::cmp::Reverse(item.score), item.start));
        let mut used = HashSet::new();
        let mut used_terms = HashSet::new();
        let mut chosen = Vec::new();
        for item in found {
            let glyph = item.candidate.emoji.as_str();
            if !used.insert(glyph)
                || !used_terms.insert(item.term.clone())
                || last_terms
                    .get(&item.term)
                    .is_some_and(|previous| order - previous <= spacing)
                || last
                    .get(glyph)
                    .is_some_and(|previous| order - previous <= spacing)
            {
                continue;
            }
            if let Some(decoration) = annotation(line, &item) {
                last.insert(glyph, order);
                last_terms.insert(item.term, order);
                chosen.push(decoration);
                if chosen.len() >= limit {
                    break;
                }
            }
        }
        chosen.sort_by_key(|item| item.after_utf16);
        result.extend(chosen);
        if result.len() >= MAX_ANNOTATIONS {
            result.truncate(MAX_ANNOTATIONS);
            break;
        }
    }
    result
}

struct CacheEntry {
    document: Weak<Document>,
    frequency: Frequency,
    annotations: Arc<Vec<Annotation>>,
}

#[derive(Default)]
pub struct AnnotationCache(VecDeque<CacheEntry>);

impl AnnotationCache {
    pub fn get(&mut self, document: &Arc<Document>, frequency: Frequency) -> Arc<Vec<Annotation>> {
        self.0.retain(|cached| cached.document.strong_count() != 0);
        let pointer = Arc::downgrade(document);
        if let Some(index) = self
            .0
            .iter()
            .position(|cached| cached.frequency == frequency && cached.document.ptr_eq(&pointer))
        {
            if let Some(entry) = self.0.remove(index) {
                let annotations = entry.annotations.clone();
                self.0.push_back(entry);
                return annotations;
            }
        }
        let annotations = Arc::new(annotate(document, frequency));
        self.0.push_back(CacheEntry {
            document: pointer,
            frequency,
            annotations: annotations.clone(),
        });
        if self.0.len() > MAX_CACHE_ENTRIES {
            self.0.pop_front();
        }
        annotations
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lyrics::{
        model::{Confidence, Identity, Source},
        parser,
    };

    fn document(text: &str) -> Document {
        parser::plain(
            Document::new(
                Identity {
                    title: "Fixture".into(),
                    artist: "Lyricz".into(),
                    album: "".into(),
                    duration_ms: None,
                },
                Source::Local,
                Confidence::Imported,
            ),
            text,
        )
        .unwrap()
    }

    #[test]
    fn visual_icons_allow_repeated_words_and_lines() {
        let doc = document("rain rain rain rain\nrain rain rain rain");
        assert_eq!(annotate(&doc, Frequency::Every).len(), 8);
    }

    #[test]
    fn uses_cldr_sequences_and_prefers_phrases() {
        assert!(index()["rain"].len() >= 2);
        let fixtures = document("A broken heart meets a shooting star tonight above the ocean");
        let matches = annotate(&fixtures, Frequency::High);
        assert_eq!((matches[0].first_token, matches[0].last_token), (1, 2));
        assert_eq!(matches[0].value, "💔");
        assert_eq!(matches[1].value, "🌠");
        assert!(annotate(&document("A heart on fire"), Frequency::Low)
            .iter()
            .any(|item| item.value == "❤️‍🔥"));
    }

    #[test]
    fn light_luggage_is_not_illumination() {
        assert!(annotate(&document("pack light"), Frequency::High).is_empty());
        assert!(!annotate(&document("porch light"), Frequency::High).is_empty());
    }
    #[test]
    fn word_boundaries_and_context_reject_false_positives() {
        for lyric in [
            "Train a business relationship",
            "The orange wall",
            "The movie star wore blue",
            "Wind up the clock",
            "A heart attack in the hospital",
            "Cut a key for the computer",
        ] {
            assert!(
                annotate(&document(lyric), Frequency::High).is_empty(),
                "{lyric}"
            );
        }
        assert_eq!(
            annotate(&document("Waves on the ocean shore"), Frequency::High)[0].value,
            "🌊"
        );
        assert!(!annotate(&document("Stars over Café"), Frequency::Medium).is_empty());
    }

    #[test]
    fn frequency_limits_and_repetition_are_deterministic() {
        let lyrics = document("Love the rain beneath the stars above the ocean\nA broken heart\nShine in the moonlight\nLove against the rain");
        let counts: Vec<_> = [
            Frequency::Off,
            Frequency::Low,
            Frequency::Medium,
            Frequency::High,
        ]
        .into_iter()
        .map(|frequency| annotate(&lyrics, frequency).len())
        .collect();
        assert_eq!(counts[0], 0);
        assert!(
            counts[1] > 0 && counts[1] < counts[2] && counts[2] < counts[3],
            "{counts:?}"
        );
        let repeated = document("Love\nLove\nLove\nLove");
        assert_eq!(annotate(&repeated, Frequency::Low).len(), 1);
        let first = annotate(&lyrics, Frequency::High);
        assert_eq!(first, annotate(&lyrics, Frequency::High));
        assert!(first.iter().filter(|item| item.line_id == 0).count() <= 3);
    }

    #[test]
    fn cache_shares_annotations_and_leaves_timing_and_source_unchanged() {
        let doc = Document::new(
            Identity {
                title: "Fixture".into(),
                artist: "Lyricz".into(),
                album: String::new(),
                duration_ms: None,
            },
            Source::Local,
            Confidence::Imported,
        );
        let doc = Arc::new(
            parser::lrc(doc, "[00:04.00]<00:04.10>雨 👩‍🚀 <00:04.70>rain<00:05.50>").unwrap(),
        );
        let before = doc.clone();
        let mut cache = AnnotationCache::default();
        let a = cache.get(&doc, Frequency::High);
        let b = cache.get(&doc, Frequency::High);
        assert!(Arc::ptr_eq(&a, &b));
        assert_eq!(a[0].last_token, 1);
        assert_eq!(a[0].after_utf16, Some("雨 👩‍🚀 rain".encode_utf16().count()));
        assert_eq!(*doc, *before);
        assert_eq!(doc.lines[0].tokens[1].start_ms, Some(4700));
        assert!(doc.annotations.is_empty());
    }
}
