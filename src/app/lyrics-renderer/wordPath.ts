import type { Annotation, Line } from "../../platform/lyrics";
import { segmentLine } from "./segments.ts";
import { unit } from "./animation.ts";

export type Word = { text: string; emoji: string; start: number; end: number };

// Whitespace belongs between labels, regardless of whether LRC packed it
// inside the previous token or supplied it separately.
export function wordScore(
  line: Line,
  next: number | null | undefined,
  notes: readonly Annotation[],
) {
  const start = line.startMs ?? 0;
  const words: Word[] = [];
  let space = true;
  for (const part of segmentLine(line, notes)) {
    for (const fragment of part.text.match(/\s+|\S+/gu) ?? []) {
      if (!fragment.trim()) {
        space = true;
        continue;
      }
      if (space)
        words.push({
          text: "",
          emoji: "",
          start: line.tokens[part.tokenIndex]?.startMs ?? -1,
          end: 0,
        });
      words[words.length - 1].text += fragment;
      space = false;
    }
    if (part.emoji && words.length)
      words[words.length - 1].emoji += part.emoji.value;
  }
  // Interpolate only within untimed runs. Authentic starts always win.
  const end = line.endMs ?? next ?? start + Math.max(2000, words.length * 380);
  let i = 0;
  while (i < words.length) {
    const from = Math.max(start, words[i].start);
    let j = i + 1;
    while (j < words.length && words[j].start <= from) j++;
    const until = words[j]?.start ?? end;
    const weights = words
      .slice(i, j)
      .map((w) => Math.sqrt(Math.min(10, w.text.length)));
    const total = weights.reduce((a, b) => a + b, 0);
    let cursor = from;
    for (let k = i; k < j; k++) {
      words[k].start = cursor;
      cursor += (Math.max(0, until - from) * weights[k - i]) / total;
      words[k].end = cursor;
    }
    i = j;
  }
  return words;
}

export type Point = { x: number; y: number };
// Jittered cells keep labels disjoint. A seeded path replays on seek.
export function starPath(count: number, seed: number, aspect: number) {
  const cols = Math.max(
    1,
    Math.min(
      count > 2 ? Math.ceil(count / 2) : count,
      Math.round(Math.sqrt(count * aspect * 0.8)),
    ),
  );
  const rows = Math.ceil(count / cols);
  let state = (seed + 1) >>> 0;
  const random = () =>
    (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
  const points = Array.from({ length: cols * rows }, (_, i) => ({
    x: ((i % cols) + 0.39 + 0.22 * random()) / cols,
    y: (Math.floor(i / cols) + 0.31 + 0.23 * random()) / rows,
  }));
  const path: Point[] = [];
  let last = { x: random() > 0.5 ? 0 : 1, y: random() };
  const origin = last;
  while (path.length < count) {
    let best = -1,
      index = 0;
    points.forEach((p, i) => {
      const score =
        Math.hypot((p.x - last.x) * aspect, p.y - last.y) *
        (0.8 + 0.2 * random());
      if (score > best) {
        best = score;
        index = i;
      }
    });
    last = points.splice(index, 1)[0];
    path.push(last);
  }
  return { path, cols, rows, origin };
}

export function arrival(
  words: Word[],
  i: number,
  position: number,
  speed: number,
) {
  const word = words[i];
  const span = Math.min(
    36000 / Math.max(1, speed),
    Math.max(
      1,
      (word.start - (words[i - 1]?.start ?? word.start - 390)) * 0.88,
    ),
  );
  return unit(1 + (position - word.start) / span);
}
