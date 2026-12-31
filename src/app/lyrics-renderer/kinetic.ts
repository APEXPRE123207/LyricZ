import type { Annotation, LyricsDocument } from "../../platform/lyrics";
import { wordScore, type Word } from "./wordPath.ts";
import { unit } from "./animation.ts";

export const kineticStyles = [
  "fisheye",
  "visual",
  "fisheye-visual",
  "wall",
  "butter",
  "slot-machine",
];

export function songWords(
  doc: LyricsDocument,
  notes: ReadonlyMap<number, readonly Annotation[]>,
) {
  const words: Word[] = [];
  const ends = new Map<number, number>();
  const starts = new Map<number, number>();
  for (const [i, line] of doc.lines.entries()) {
    if (line.gap || line.startMs === null) continue;
    starts.set(line.id, words.length);
    const list = wordScore(
      line,
      doc.lines[i + 1]?.startMs,
      notes.get(line.id) ?? [],
    );
    for (const word of list) words.push(word);
    ends.set(line.id, words.length);
  }
  return { words, starts, ends };
}

export function focusAt(words: Word[], t: number) {
  let lo = 0,
    hi = words.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (words[mid].start <= t) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1);
}

// Move through the focus plane around the onset, then hold the baseline still.
export function lensCenter(
  words: Word[],
  i: number,
  t: number,
  speed: number,
  reduced: boolean,
) {
  if (reduced) return i;
  const boundary =
    words[i + 1] && t > (words[i].start + words[i + 1].start) / 2 ? i + 1 : i;
  if (!boundary) return 0;
  const span = Math.max(
    1,
    Math.min(
      32000 / speed,
      (words[boundary].start - words[boundary - 1].start) * 0.78,
      ((words[boundary + 1]?.start ?? Infinity) - words[boundary].start) * 0.78,
    ),
  );
  const p = unit((t - words[boundary].start) / span + 0.5);
  return boundary - 1 + p * p * (3 - 2 * p);
}

export function bend(distance: number, x: number, power: number) {
  const strength =
    Math.sign(distance) * Math.min(1, Math.abs(distance)) * power;
  return { y: -strength * x * x * 0.32, angle: -strength * x * 26 };
}

// Preserve line breaks and balance long lines without a one-word tail.
export function posterRows(words: Word[], ends: Map<number, number>) {
  const rows = [];
  let index = 0;
  for (const end of ends.values()) {
    while (index < end) {
      const remaining = end - index;
      const width = Math.ceil(remaining / Math.ceil(remaining / 6));
      const items = words.slice(index, Math.min(end, index + width));
      rows.push({ index, items, order: rows.length });
      index += items.length;
    }
  }
  return rows;
}

export function reelDrop(
  elapsed: number,
  span: number,
  column: number,
  letter: number,
  length: number,
) {
  const q = unit(
    elapsed / span - column * 0.21 - (0.36 * letter) / Math.max(1, length - 1),
  );
  return { offset: (1 - q) ** 3 - 2.3 * q * (1 - q) ** 2, alpha: unit(q * 5) };
}

// One turn per phrase. Seeded so seeking back gives the same wall.
export function cubeTurns(count: number, seed: number) {
  let previous = 0;
  return Array.from({ length: count }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const choices = [1, -1, 2, -2].filter((n) => n !== -previous);
    previous = choices[seed % choices.length];
    return previous;
  });
}

export function lyricRows(words: Word[], ends: Map<number, number>) {
  let index = 0;
  const rows = [];
  for (const end of ends.values()) {
    if (end > index)
      rows.push({ index, items: words.slice(index, end), order: rows.length });
    index = end;
  }
  return rows;
}
export function butterReveal(word: Word, t: number, speed: number) {
  return unit(
    (t - word.start) /
      Math.max(1, Math.min(32000 / speed, (word.end - word.start) * 0.65)),
  );
}

// Neighbouring faces wrap at the song edges. Only the center face drives time.
export function roomRows(
  poster: ReturnType<typeof posterRows>,
  start: number,
  end: number,
) {
  if (!poster.length) return [];
  const first = Math.max(
    0,
    poster.findIndex((r) => r.index === start),
  );
  const after = poster.findIndex((r) => r.index >= end);
  const last = after < 0 ? poster.length : after;
  return Array.from({ length: last - first + 5 }, (_, i) => {
    const order = first + i - 2;
    return {
      ...poster[((order % poster.length) + poster.length) % poster.length],
      order,
    };
  });
}
