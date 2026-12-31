import type { Annotation, Line } from "../../platform/lyrics";
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function graphemes(text: string) {
  return [...segmenter.segment(text)].map((part) => ({
    text: part.segment,
    index: part.index,
  }));
}

export function groupAnnotations(annotations: readonly Annotation[]) {
  const groups = new Map<number, Annotation[]>();
  for (const annotation of annotations) {
    if (
      !annotation ||
      annotation.kind !== "emoji" ||
      !Number.isInteger(annotation.lineId)
    )
      continue;
    const items = groups.get(annotation.lineId) ?? [];
    if (items.length < 32) items.push(annotation);
    groups.set(annotation.lineId, items);
  }
  return groups;
}

export type RenderSegment = {
  key: string;
  tokenIndex: number;
  text: string;
  emoji?: { id: string; value: string; label: string };
};

export function segmentLine(
  line: Line,
  annotations: readonly Annotation[] = [],
): RenderSegment[] {
  if (
    !line.tokens.length ||
    line.tokens.map((token) => token.text).join("") !== line.text
  ) {
    return [{ key: `${line.id}:line`, tokenIndex: -1, text: line.text }];
  }
  if (annotations.length === 0)
    return line.tokens.map((token, index) => ({
      key: `${line.id}:${token.id}:0`,
      tokenIndex: index,
      text: token.text,
    }));

  const boundaries = graphemes(line.text);
  const preceding = new Map(
    boundaries.map((part, index) => [
      boundaries[index + 1]?.index ?? line.text.length,
      part,
    ]),
  );
  const tokens = new Map(line.tokens.map((token, index) => [token.id, index]));
  const usedIds = new Set<string>();
  const usedAnchors = new Set<number>();
  const valid = annotations
    .filter((annotation) => {
      const first = tokens.get(annotation.firstToken);
      const last = tokens.get(annotation.lastToken);
      const end = annotation.afterUtf16;
      if (
        annotation.lineId !== line.id ||
        typeof annotation.id !== "string" ||
        !annotation.id ||
        typeof annotation.value !== "string" ||
        annotation.value.length > 32 ||
        !/\p{Extended_Pictographic}/u.test(annotation.value) ||
        graphemes(annotation.value).length !== 1 ||
        first === undefined ||
        last === undefined ||
        first > last ||
        end == null ||
        !preceding.has(end) ||
        usedIds.has(annotation.id) ||
        usedAnchors.has(end)
      )
        return false;
      usedIds.add(annotation.id);
      usedAnchors.add(end);
      return true;
    })
    .sort((a, b) => (a.afterUtf16 ?? 0) - (b.afterUtf16 ?? 0));

  let cursor = 0;
  return line.tokens.flatMap((token, tokenIndex) => {
    const start = cursor;
    const end = start + token.text.length;
    cursor = end;
    const pieces: RenderSegment[] = [];
    let from = start;
    for (const annotation of valid) {
      const after = annotation.afterUtf16 ?? -1;
      const anchor = preceding.get(after);
      if (
        !anchor ||
        anchor.index < from ||
        after > end ||
        annotation.lastToken !== token.id ||
        !annotation.id
      )
        continue;
      if (anchor.index > from)
        pieces.push({
          key: `${line.id}:${token.id}:${from - start}`,
          tokenIndex,
          text: line.text.slice(from, anchor.index),
        });
      pieces.push({
        key: `${line.id}:${token.id}:${anchor.index - start}`,
        tokenIndex,
        text: anchor.text,
        emoji: {
          id: annotation.id,
          value: annotation.value,
          label: annotation.label || "",
        },
      });
      from = after;
    }
    if (end > from)
      pieces.push({
        key: `${line.id}:${token.id}:${from - start}`,
        tokenIndex,
        text: line.text.slice(from, end),
      });
    return pieces;
  });
}
