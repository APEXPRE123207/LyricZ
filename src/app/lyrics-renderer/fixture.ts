import type { Annotation, LyricsDocument, Timing } from "../../platform/lyrics";
import type { EmojiFrequency } from "../lyricAppearance";
const phrases = [
  "The city folds away",
  "Moon over the water",
  "We catch the light",
  "Stars on our sleeves",
  "夜空 under my feet",
  "Home before sunrise",
];
export const duration = phrases.length * 4000;
export function fixture(timing: Timing = "word"): LyricsDocument {
  return {
    version: 1,
    track: {
      title: "Paper Harbour",
      artist: "Lyricz",
      album: "Studio",
      durationMs: duration,
    },
    source: "local",
    providerId: null,
    format:
      timing === "none" ? "plain" : timing === "line" ? "lrc" : "enhancedLrc",
    timing,
    confidence: "imported",
    original: phrases.join("\n"),
    metadata: {},
    fileOffsetMs: 0,
    annotations: [],
    lines: phrases.map((text, id) => {
      const start = id * 4000,
        parts = text.split(/( )/),
        step = 8000 / (parts.length + 1);
      return {
        id,
        text,
        startMs: timing === "none" ? null : start,
        endMs: timing === "none" ? null : start + 4000,
        gap: false,
        tokens: parts.map((text, i) => {
          const timed = timing === "word" && i % 2 === 0;
          return {
            id: i,
            text,
            startMs: timed ? Math.round(start + (i / 2) * step) : null,
            endMs: timed ? Math.round(start + (i / 2 + 1) * step) : null,
          };
        }),
      };
    }),
  };
}
const icons: Record<string, string> = {
  city: "🌃",
  Moon: "🌙",
  water: "🌊",
  light: "💡",
  Stars: "✨",
  夜空: "🌌",
  Home: "🏠",
  sunrise: "🌅",
};
export function symbols(
  doc: LyricsDocument,
  frequency: EmojiFrequency,
): Annotation[] {
  return doc.lines.flatMap((line) => {
    let end = 0;
    return line.tokens
      .flatMap((token) => {
        end += token.text.length;
        return icons[token.text]
          ? [
              {
                kind: "emoji" as const,
                lineId: line.id,
                firstToken: token.id,
                lastToken: token.id,
                value: icons[token.text],
                afterUtf16: end,
                id: token.text,
              },
            ]
          : [];
      })
      .slice(
        0,
        frequency === "every"
          ? 32
          : frequency === "high"
            ? 2
            : frequency === "medium" || (frequency === "low" && line.id % 2)
              ? 1
              : 0,
      );
  });
}
export function label(name: string) {
  return (
    (
      {
        "Native Design": "Conversation",
        "Native Design Money": "Transactions",
        "Native Design Map": "Map",
        "Native Design Notifications": "Notifications",
      } as Record<string, string>
    )[name] ?? name
  );
}
