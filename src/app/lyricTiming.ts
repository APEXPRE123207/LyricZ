import type { Line, LyricsDocument } from "../platform/lyrics";

export function lyricsIndex(document: LyricsDocument) {
  const lines = document.lines.filter(
    (line): line is Line & { startMs: number } => line.startMs !== null,
  );
  return {
    lines,
    words: lines.map((line) =>
      line.tokens.flatMap((token, index) =>
        token.startMs === null || !token.text.trim()
          ? []
          : [{ startMs: token.startMs, endMs: token.endMs, index }],
      ),
    ),
  };
}

function previousIndex(
  entries: ReadonlyArray<{ startMs: number }>,
  position: number,
) {
  let low = 0;
  let high = entries.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (entries[middle].startMs <= position) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

export type Cue = {
  previous: number;
  line: number;
  next: number;
  word: number;
  boundary: number;
};

export function currentCue(
  index: ReturnType<typeof lyricsIndex>,
  position: number,
  ended = false,
): Cue {
  const { lines, words } = index;
  if (ended)
    return { previous: -1, line: -1, next: -1, word: -1, boundary: Infinity };
  const candidate = previousIndex(lines, position);
  const row = lines[candidate];
  const next = candidate + 1 < lines.length ? candidate + 1 : -1;
  let boundary = lines[next]?.startMs ?? Infinity;
  const active =
    row && !row.gap && (row.endMs === null || position < row.endMs);
  let word = -1;
  if (active) {
    const tokens = words[candidate];
    const tokenIndex = previousIndex(tokens, position);
    const token = tokens[tokenIndex];
    if (token && (token.endMs === null || position < token.endMs)) {
      word = token.index;
      boundary = Math.min(boundary, token.endMs ?? Infinity);
    }
    boundary = Math.min(
      boundary,
      row.endMs ?? Infinity,
      tokens[tokenIndex + 1]?.startMs ?? Infinity,
    );
  }
  return {
    previous: active ? candidate - 1 : candidate,
    line: active ? candidate : -1,
    next,
    word,
    boundary,
  };
}

export function effectivePosition(
  position: number,
  fileOffset: number,
  globalOffset: number,
  trackOffset: number,
) {
  return position + fileOffset + globalOffset + trackOffset;
}
