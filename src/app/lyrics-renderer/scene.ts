export function points(amount: number, cue: number) {
  const count = Number.isFinite(amount)
    ? Math.max(5, Math.min(32, Math.round(amount * 0.32)))
    : 12;
  return Array.from({ length: count }, (_, i) => ({
    x: 12 + ((i * 137 + cue * 13) % 575),
    y: (i % 2 ? 148 : 9) + ((i * 15 + cue * 7) % 44),
  }));
}

export function density(
  compact: boolean,
  { width, height }: { width: number; height: number },
) {
  return compact &&
    (!Number.isFinite(height) ||
      !Number.isFinite(width) ||
      height < 140 ||
      width < 300)
    ? "compact"
    : "normal";
}

const clusters = new Intl.Segmenter(undefined, { granularity: "grapheme" });
export function stageLayout(
  viewport: { width: number; height: number },
  text: string,
  size: number,
  compact: boolean,
) {
  const w =
    Number.isFinite(viewport.width) && viewport.width > 0
      ? viewport.width
      : 400;
  const h =
    Number.isFinite(viewport.height) && viewport.height > 0
      ? viewport.height
      : 240;
  let units = 0;
  for (const { segment } of clusters.segment(text))
    units +=
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Extended_Pictographic}]/u.test(
        segment,
      )
        ? 1.75
        : 1;
  const rows = units > 55 ? Math.min(5, Math.ceil(units / 46)) : 1;
  const font = Math.max(
    11,
    Math.min(
      h * (compact ? 0.24 : 0.145),
      w * 0.076,
      (w * 1.45 * rows) / Math.max(8, units),
    ) *
      (size / 32) ** 0.65,
  );
  return {
    font: Math.min(font, h / (rows * 1.45)),
    height: Math.max(60, h * 0.74),
  };
}
