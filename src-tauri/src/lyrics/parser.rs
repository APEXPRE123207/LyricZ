use super::model::*;
use serde::Deserialize;

fn timestamp(value: &str) -> Option<u64> {
    let (minutes, rest) = value.split_once(':')?;
    let (seconds, fraction) = rest.split_once(['.', ':']).unwrap_or((rest, ""));
    if minutes.is_empty()
        || seconds.len() != 2
        || fraction.len() > 3
        || !minutes
            .bytes()
            .chain(seconds.bytes())
            .chain(fraction.bytes())
            .all(|byte| byte.is_ascii_digit())
    {
        return None;
    }
    let seconds: u64 = seconds.parse().ok()?;
    if seconds >= 60 {
        return None;
    }
    let tail = if fraction.is_empty() {
        0
    } else {
        fraction.parse::<u64>().ok()? * 10_u64.pow(3 - fraction.len() as u32)
    };
    let time = minutes
        .parse::<u64>()
        .ok()?
        .checked_mul(60_000)?
        .checked_add(seconds * 1000 + tail)?;
    (time <= MAX_TIME).then_some(time)
}

fn untimed(text: &str) -> Vec<Token> {
    text.split_inclusive(char::is_whitespace)
        .enumerate()
        .map(|(id, word)| Token {
            id,
            text: word.into(),
            start_ms: None,
            end_ms: None,
        })
        .collect()
}

fn enhanced(text: &str, line_start: u64) -> (String, Vec<Token>, Option<u64>) {
    let mut words: Vec<Token> = Vec::new();
    let mut cursor = 0;
    let mut marker = None;
    let mut position = 0;
    while let Some(start) = text[position..].find('<').map(|index| position + index) {
        let Some(end) = text[start..].find('>').map(|index| start + index) else {
            break;
        };
        position = end + 1;
        let Some(time) = timestamp(&text[start + 1..end]) else {
            continue;
        };
        if time < line_start || marker.is_some_and(|previous| time < previous) {
            return (text.into(), untimed(text), None);
        }
        if start > cursor {
            words.push(Token {
                id: words.len(),
                text: text[cursor..start].into(),
                start_ms: marker,
                end_ms: marker.map(|_| time),
            });
        }
        marker = Some(time);
        cursor = end + 1;
    }
    if marker.is_none() {
        return (text.into(), untimed(text), None);
    }
    if cursor < text.len() {
        words.push(Token {
            id: words.len(),
            text: text[cursor..].into(),
            start_ms: marker,
            end_ms: None,
        });
    }
    let clean = words.iter().map(|word| word.text.as_str()).collect();
    (
        clean,
        words,
        (cursor == text.len()).then_some(marker).flatten(),
    )
}

fn check(text: &str) -> Result<&str, String> {
    if text.len() > MAX_TEXT {
        return Err("Lyrics exceed 256 KiB".into());
    }
    if text.contains('\0') {
        return Err("Lyrics must be a UTF-8 text file".into());
    }
    Ok(text.trim_start_matches('\u{feff}'))
}

pub fn plain(mut doc: Document, input: &str) -> Result<Document, String> {
    let input_clean = check(input)?;
    if input_clean.trim().is_empty() {
        return Err("Lyrics are empty".into());
    }
    let mut tokens = 0;
    for line in input_clean.lines() {
        if tokens >= MAX_TOKENS || doc.lines.len() >= MAX_LINES {
            return Err("Lyrics contain too many lines or tokens".into());
        }
        let parts = untimed(line);
        tokens += parts.len();
        doc.lines.push(Line {
            id: doc.lines.len(),
            text: line.into(),
            start_ms: None,
            end_ms: None,
            gap: line.trim().is_empty(),
            tokens: parts,
        });
    }
    if tokens > MAX_TOKENS {
        return Err("Lyrics contain too many tokens".into());
    }
    doc.original = input.into();
    Ok(doc)
}

pub fn lrc(mut doc: Document, input: &str) -> Result<Document, String> {
    let mut tokens = 0;
    let mut rendered = 0;
    for row in check(input)?.lines() {
        let mut remaining = row.trim_start();
        let mut starts = Vec::new();
        while let Some(body) = remaining
            .strip_prefix('[')
            .and_then(|body| body.split_once(']'))
        {
            let (tag, next) = body;
            if let Some(start) = timestamp(tag) {
                if starts.len() >= 32 {
                    return Err("Too many timestamps on one LRC line".into());
                }
                starts.push(start);
            } else if let Some((name, value)) = tag.split_once(':').filter(|(name, _)| {
                !name.is_empty() && name.bytes().all(|byte| byte.is_ascii_alphabetic())
            }) {
                if !starts.is_empty() {
                    break;
                }
                let name = name.to_ascii_lowercase();
                if name == "offset" {
                    if let Ok(offset) = value.trim().parse::<i64>() {
                        doc.file_offset_ms = offset.clamp(-86_400_000, 86_400_000);
                    }
                } else if doc.metadata.len() < 32 {
                    doc.metadata.insert(name, value.trim().into());
                }
            } else {
                break;
            }
            remaining = next;
        }
        if starts.is_empty() {
            continue;
        }
        rendered += remaining.len() * starts.len();
        if rendered > MAX_TEXT * 2 {
            return Err("Repeated timestamps expand lyrics beyond the display limit".into());
        }
        let (text, words, end_ms) = enhanced(remaining, starts[0]);
        for (index, start) in starts.into_iter().enumerate() {
            let parts = if index == 0 {
                words.clone()
            } else {
                untimed(&text)
            };
            tokens += parts.len();
            if tokens > MAX_TOKENS || doc.lines.len() >= MAX_LINES {
                return Err("Lyrics contain too many lines or tokens".into());
            }
            doc.lines.push(Line {
                id: doc.lines.len(),
                gap: text.trim().is_empty(),
                text: text.clone(),
                start_ms: Some(start),
                end_ms: if index == 0 { end_ms } else { None },
                tokens: parts,
            });
        }
    }
    if doc.lines.is_empty() || doc.lines.iter().all(|line| line.gap) {
        return Err("No valid timed lyrics in this LRC file".into());
    }
    finish_timed(&mut doc);
    doc.format = if doc.timing == Timing::Word {
        Format::EnhancedLrc
    } else {
        Format::Lrc
    };
    doc.original = input.into();
    Ok(doc)
}

fn finish_timed(doc: &mut Document) {
    doc.lines.sort_by_key(|line| line.start_ms);
    doc.timing = if doc.lines.iter().any(|line| {
        !line.gap
            && line
                .tokens
                .iter()
                .any(|word| word.start_ms.is_some() && !word.text.trim().is_empty())
    }) {
        Timing::Word
    } else {
        Timing::Line
    };
}

#[derive(Deserialize)]
struct NativeDocument {
    version: String,
    lines: Option<Vec<NativeLine>>,
    plain: Option<String>,
}
#[derive(Deserialize)]
struct NativeLine {
    text: String,
    start_ms: u64,
    end_ms: Option<u64>,
    words: Option<Vec<NativeWord>>,
}
#[derive(Deserialize)]
struct NativeWord {
    text: String,
    start_ms: u64,
    end_ms: Option<u64>,
}

pub fn lyricsfile(mut doc: Document, input: &str) -> Result<Document, String> {
    let data = serde_saphyr::from_str::<NativeDocument>(check(input)?)
        .map_err(|_| "Invalid Lyricsfile".to_owned())?;
    if data.version != "1.0" {
        return Err("Unsupported Lyricsfile version".into());
    }
    let mut total = 0;
    for line in data.lines.unwrap_or_default() {
        if line.start_ms > MAX_TIME
            || line
                .end_ms
                .is_some_and(|end| end < line.start_ms || end > MAX_TIME)
        {
            return Err("Invalid Lyricsfile line timing".into());
        }
        let tokens = line
            .words
            .filter(|words| {
                !words.is_empty()
                    && words
                        .iter()
                        .map(|word| word.text.as_str())
                        .collect::<String>()
                        == line.text
                    && words
                        .windows(2)
                        .all(|pair| pair[0].start_ms <= pair[1].start_ms)
                    && words.iter().all(|word| {
                        word.start_ms >= line.start_ms
                            && word.start_ms <= line.end_ms.unwrap_or(MAX_TIME)
                            && word.end_ms.is_none_or(|end| {
                                end >= word.start_ms && end <= line.end_ms.unwrap_or(MAX_TIME)
                            })
                    })
            })
            .map_or_else(
                || untimed(&line.text),
                |words| {
                    words
                        .into_iter()
                        .enumerate()
                        .map(|(id, word)| Token {
                            id,
                            text: word.text,
                            start_ms: Some(word.start_ms),
                            end_ms: word.end_ms,
                        })
                        .collect()
                },
            );
        total += tokens.len();
        if total > MAX_TOKENS || doc.lines.len() >= MAX_LINES {
            return Err("Too many Lyricsfile lines or tokens".into());
        }
        doc.lines.push(Line {
            id: doc.lines.len(),
            gap: line.text.trim().is_empty(),
            text: line.text,
            start_ms: Some(line.start_ms),
            end_ms: line.end_ms,
            tokens,
        });
    }
    if doc.lines.is_empty() {
        doc = plain(doc, data.plain.as_deref().ok_or("Empty Lyricsfile")?)?;
    } else {
        finish_timed(&mut doc);
    }
    doc.format = Format::Lyricsfile;
    doc.original = input.into();
    Ok(doc)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn document() -> Document {
        Document::new(
            Identity {
                title: "Fixture".into(),
                artist: "Test".into(),
                album: "".into(),
                duration_ms: None,
            },
            Source::Local,
            Confidence::Imported,
        )
    }

    #[test]
    fn lrc_keeps_unicode_offsets_duplicates_and_gaps() {
        let input = "[ar:Lyricz]\n[00:08.1][00:01.234]  Café, 夜！\n[00:06.01]\n[offset:+130]";
        let doc = lrc(document(), input).unwrap();
        assert_eq!(doc.original, input);
        assert_eq!(doc.metadata["ar"], "Lyricz");
        assert_eq!(doc.file_offset_ms, 130);
        assert_eq!(
            doc.lines
                .iter()
                .map(|line| line.start_ms.unwrap())
                .collect::<Vec<_>>(),
            [1234, 6010, 8100]
        );
        assert_eq!(doc.lines[0].text, "  Café, 夜！");
        assert!(doc.lines[1].gap);
    }

    #[test]
    fn enhanced_lrc_uses_only_explicit_word_and_end_markers() {
        let doc = lrc(
            document(),
            "[00:02.00][00:12.00]<00:02.10>Soft <00:02.50>rain.<00:03.02>",
        )
        .unwrap();
        assert_eq!(doc.timing, Timing::Word);
        assert_eq!(doc.lines[0].text, "Soft rain.");
        assert_eq!(doc.lines[0].tokens[1].start_ms, Some(2500));
        assert_eq!(doc.lines[0].end_ms, Some(3020));
        assert!(doc.lines[1]
            .tokens
            .iter()
            .all(|word| word.start_ms.is_none()));
    }

    #[test]
    fn malformed_lrc_and_binary_inputs_are_rejected_without_adding_timestamps() {
        assert!(lrc(document(), "[00:72.1] nope").is_err());
        assert!(plain(document(), "a\0b").is_err());
        let doc = plain(document(), "Untimed\n\n雨").unwrap();
        assert!(doc.lines.iter().all(|line| line.start_ms.is_none()));
        assert!(doc.lines[1].gap);
    }

    #[test]
    fn lyricsfile_rejects_invalid_versions_and_reversed_times() {
        for input in [
            "version: '999'\nplain: sample",
            "version: '1.0'\nlines: [{text: night, start_ms: 500, end_ms: 41}]",
            "version: '1.0'\nlines: [*unknown]",
        ] {
            assert!(lyricsfile(document(), input).is_err());
        }
    }
    #[test]
    fn lyricsfile_reads_genuine_word_timings_and_drops_inconsistent_segments() {
        let input = "version: '1.0'\nlines:\n- text: 'rain now'\n  start_ms: 500\n  end_ms: 2000\n  words:\n  - {text: 'rain ', start_ms: 550, end_ms: 1000}\n  - {text: now, start_ms: 1050}\n- text: clear\n  start_ms: 3000\n  words:\n  - {text: other, start_ms: 3080}";
        let doc = lyricsfile(document(), input).unwrap();
        assert_eq!(doc.lines[0].tokens[1].start_ms, Some(1050));
        assert_eq!(doc.lines[0].tokens[1].end_ms, None);
        assert_eq!(doc.lines[1].tokens[0].start_ms, None);
    }
}
