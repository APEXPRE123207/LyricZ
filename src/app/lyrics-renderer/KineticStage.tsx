import { useLayoutEffect, useMemo, useRef } from "react";
import { useStageOptions } from "./options";
import { density } from "./scene";
import { graphemes } from "./segments";
import { runAnimation, unit } from "./animation";
import {
  posterRows,
  roomRows,
  lyricRows,
  cubeTurns,
  butterReveal,
  reelDrop,
  bend,
  focusAt,
  lensCenter,
  songWords,
} from "./kinetic";
import type { RendererProps } from "./types";
import "./kinetic.css";

export function KineticStage({
  document: doc,
  current,
  annotations,
  design,
  sample,
  appearance,
  viewport,
  compact,
  reduced,
  activeWord,
}: RendererProps & { design: string }) {
  const root = useRef<HTMLDivElement>(null);
  const { rate, vertical } = useStageOptions();
  const { amount, speed, size, frequency } = appearance;
  const power = amount / 100;
  const wall = design === "wall" && !reduced,
    slot = design === "slot-machine",
    butter = design === "butter";
  const curved = design.startsWith("fisheye");
  const { words, starts, ends } = useMemo(
    () => songWords(doc, annotations),
    [doc, annotations],
  );
  const start = starts.get(current!.id) ?? 0;
  const count = slot ? 3 : butter ? 8 : 1;
  const lines = useMemo(() => lyricRows(words, ends), [words, ends]);
  const cues = useMemo(() => lines.map((line) => line.items[0]), [lines]);
  const poster = useMemo(
    () => (wall ? posterRows(words, ends) : []),
    [wall, words, ends],
  );
  const turns = useMemo(
    () => cubeTurns(poster.length, doc.original?.length ?? 0),
    [poster, doc.original],
  );
  const end = ends.get(current!.id) ?? start;
  const first = butter
    ? start
    : Math.max(0, Math.floor(start / count) - 4) * count;
  const last = Math.min(words.length, end + 8);
  const h = viewport.height || 240,
    w = viewport.width || 480;
  const font = Math.min(
    size * 1.35,
    h / (butter ? 4.45 : slot ? 3 : 4.6),
    w * 0.14,
  );
  const rows = useMemo(() => {
    if (!wall && !butter && !slot) {
      const i = lines.findIndex((l) => l.index === start);
      return lines.slice(Math.max(0, i - 2), i + 3);
    }
    if (wall) return roomRows(poster, start, end);
    const result = [];
    for (let i = first; i < last; i += count) {
      let until = Math.min(i + count, words.length);
      if (butter) until = Math.min(until, end);
      if (i >= until) break;
      result.push({ order: 0, index: i, items: words.slice(i, until) });
    }
    return result;
  }, [
    start,
    first,
    last,
    words,
    count,
    butter,
    end,
    wall,
    poster,
    slot,
    lines,
  ]);

  useLayoutEffect(() => {
    if (!root.current || !words.length) return;
    root.current.style.setProperty("--soft", power * 0.28 + "em");
    const available = Math.min(w * 0.88, root.current.clientWidth * 0.96);
    const side = Math.min(available, h);
    const perspective = side * (0.45 - power * 0.15);
    root.current.style.setProperty("--side", side + "px");
    const nodes = Array.from(root.current.children, (el, r) => {
      const row = el as HTMLElement;
      const width = Math.max(1, row.offsetWidth);
      return {
        row,
        fit: Math.min(1, available / width),
        ...rows[r],
        labels: Array.from(
          row.querySelectorAll<HTMLElement>(".kin-label"),
          (label) => ({
            label,
            right: label.offsetLeft + label.offsetWidth,
            glyphs: curved
              ? Array.from(
                  label.querySelectorAll("i"),
                  (i) =>
                    ((label.offsetLeft + i.offsetLeft + i.offsetWidth / 2) /
                      width) *
                      2 -
                    1,
                )
              : [],
            letters: Array.from(label.querySelectorAll("i")),
            icon: label.querySelector("span"),
          }),
        ),
      };
    });
    if (wall)
      for (const node of nodes) {
        for (const { label } of node.labels) {
          const ink = label.querySelector("b")!;
          const sx = (label.clientWidth * 0.91) / Math.max(1, ink.offsetWidth);
          const sy = (label.clientHeight * 0.9) / Math.max(1, ink.offsetHeight);
          ink.style.transform =
            "scale(" +
            Math.min(sx, sy * 1.45) +
            "," +
            Math.min(sy, sx * 2.45) +
            ")";
        }
      }
    const interval = rate === "20 FPS" ? 50 : rate === "30 FPS" ? 33 : 0;
    let previous = -Infinity;
    return runAnimation(
      (now) => {
        if (document.hidden) return true;
        if (now - previous < interval - 0.5) return true;
        previous = now;
        const frame = sample(now),
          t = frame.position;
        const active = focusAt(words, t);
        const center = cues.length
          ? lensCenter(cues, focusAt(cues, t), t, speed, reduced)
          : 0;
        const phase = reduced
          ? 0
          : unit(
              (t - words[active].start) /
                Math.max(1, words[active].end - words[active].start),
            );
        const currentRow = wall
          ? nodes.find(
              (n) =>
                n.order >= 0 &&
                n.order < poster.length &&
                active >= n.index &&
                active < n.index + n.items.length,
            )
          : undefined;
        const face = currentRow?.order ?? 0;
        const behind = -turns[face],
          ahead = turns[face + 1] ?? turns[face];
        const directions = [
          0,
          ahead,
          behind,
          ...[1, -1, 2, -2, 3].filter((n) => n !== ahead && n !== behind),
        ];
        const visibleFaces = [
          face,
          face + 1,
          face - 1,
          face + 2,
          face - 2,
          face + 3,
        ];
        const rotation = (axis: number, angle: number) =>
          " rotate" +
          (Math.abs(axis) === 2 ? "X" : "Y") +
          "(" +
          Math.sign(axis) * angle +
          "deg)";
        const duration = currentRow
          ? currentRow.items.at(-1)!.end - currentRow.items[0].start
          : 1;
        const q =
          currentRow && face
            ? unit(
                (t - currentRow.items[0].start) /
                  Math.max(1, Math.min(duration * 0.34, 59000 / speed)),
              )
            : 1;
        const turn = 90 * (1 - q * q * (3 - 2 * q));
        for (const { row, index, labels, items, fit, order } of nodes) {
          const d = order - center,
            distance = Math.abs(d);
          const visible =
            slot || butter
              ? active >= index && active < index + items.length
              : wall
                ? visibleFaces.includes(order)
                : distance < 2;
          row.style.visibility = visible ? "visible" : "hidden";
          if (!visible) continue;
          let y = 0,
            x = 0,
            scale = fit,
            alpha = 1;
          if (wall) {
            const faceIndex = visibleFaces.indexOf(order);
            const axis = directions[faceIndex];
            const drift = Math.sin(t * 0.00073) * power * 5;
            row.style.transform =
              "translate(-50%,-50%) perspective(" +
              perspective +
              "px) translateZ(" +
              perspective +
              "px) rotateY(" +
              drift +
              "deg) rotateX(" +
              power * 3 * Math.cos(t * 0.00097) +
              "deg)" +
              rotation(turns[face], turn) +
              rotation(axis, axis === 3 ? 180 : 90) +
              " translateZ(" +
              -side / 2 +
              "px)";
            row.style.opacity = String(
              faceIndex === 0
                ? 0.62 + 0.38 * q
                : order === face - 1
                  ? 1 - 0.45 * q
                  : 0.52,
            );
          } else if (slot || butter) {
            const duration = Math.max(
              1,
              items[items.length - 1].end - items[0].start,
            );
            const elapsed = t - items[0].start;
            const p = unit(elapsed / duration);
            const span = Math.min(
              duration * 0.32,
              (slot ? 30000 : 48000) / speed,
            );
            if (butter && !reduced) {
              const enter = 1 - unit(elapsed / span),
                exit = 1 - unit((duration - elapsed) / span);
              x = 0.65 * (enter ** 3 - exit ** 3) + 0.18 * (0.5 - p);
              y = 0.42 * (enter - exit);
              row.style.setProperty(
                "--mist",
                Math.max(enter, exit) * 0.14 + "em",
              );
              alpha = 1 - 0.87 * Math.max(enter, exit) ** 2;
            }
            for (const [j, { label, icon, letters }] of labels.entries()) {
              const on = index + j === active;
              label.style.opacity = on ? "1" : ".75";
              if (butter) {
                const reveal = reduced ? 1 : butterReveal(items[j], t, speed);
                label.style.opacity = String(
                  (on ? 1 : 0.87) * unit(reveal * 4),
                );
                // Slide the existing phrase just enough to admit each new word.
                const split =
                  items.length > 4 ? Math.ceil(items.length / 2) : items.length;
                const lo = j < split ? 0 : split;
                const hi = j < split ? split - 1 : items.length - 1;
                const last = Math.min(hi, Math.max(lo, active - index));
                const arrival =
                  reduced || lo === last
                    ? 1
                    : butterReveal(items[last], t, speed);
                const edge =
                  labels[last].right -
                  (1 - arrival) ** 3 *
                    (labels[last].right - labels[Math.max(lo, last - 1)].right);
                const shift = reduced ? 0 : (labels[hi].right - edge) / 2;
                label.style.transform =
                  "translate(" +
                  shift +
                  "px," +
                  0.3 * (1 - reveal) ** 2 +
                  "em)";
                letters.forEach((letter, k) => {
                  const progress = unit(
                    reveal * 1.7 - (0.7 * k) / Math.max(1, letters.length - 1),
                  );
                  letter.style.opacity = String(unit(progress * 2));
                  letter.style.backgroundPosition =
                    125 -
                    150 *
                      unit(
                        ((t - items[j].start) /
                          Math.max(1, items[j].end - items[j].start)) *
                          1.5 -
                          (k / letters.length) * 0.5,
                      ) +
                    "% center";
                  letter.style.transform =
                    "translateY(" + 0.32 * (1 - progress) ** 2 + "em)";
                });
              }
              if (slot) {
                letters.forEach((letter, k) => {
                  const { offset, alpha } = reelDrop(
                    elapsed,
                    span,
                    j,
                    k,
                    letters.length,
                  );
                  letter.style.transform =
                    "perspective(5em) translateY(" +
                    -offset * (0.7 + power * 1.3) +
                    "em) rotateX(" +
                    offset * 64 +
                    "deg)";
                  letter.style.opacity = String(alpha);
                });
                if (icon) {
                  icon.style.display = on ? "inline-block" : "none";
                  icon.style.transform =
                    "scale(" +
                    (1 + 0.26 * Math.sin(Math.PI * unit(phase * 3))) +
                    ")";
                }
              }
            }
          } else {
            const focus = Math.exp(-d * d * 1.8);
            y = d * (curved ? 1.38 : 1.22);
            scale *= 0.84 + 0.16 * focus;
            alpha = unit(2 - distance) * (1 - 0.39 * unit(distance));
            for (const [j, { label, letters, glyphs }] of labels.entries()) {
              const on = index + j === active;
              label.style.color = on ? "var(--lyric-highlight)" : "inherit";
              label.style.opacity = distance < 0.5 && !on ? ".84" : "1";
              if (curved)
                letters.forEach((letter, k) => {
                  const a = bend(d, glyphs[k], power * 2);
                  letter.style.transform =
                    "translateY(" +
                    a.y +
                    "em) rotate(" +
                    a.angle * 0.55 +
                    "deg)";
                });
            }
            row.style.color =
              distance < 0.5 ? "var(--lyric-color)" : "var(--lyric-inactive)";
            row.style.filter = reduced
              ? "none"
              : "blur(" + (1 - focus) * power * (curved ? 1.1 : 3.6) + "px)";
          }
          if (wall)
            for (const [j, { label, letters }] of labels.entries()) {
              const progress =
                index + j < active
                  ? 1
                  : index + j > active
                    ? 0
                    : reduced
                      ? 1
                      : unit(phase * 1.35);
              label.style.opacity = String(
                index + j < active ? 0.95 : index + j === active ? 1 : 0.48,
              );
              letters.forEach((letter, k) => {
                const p = unit(progress * (letters.length + 1) - k);
                letter.style.transform =
                  "scale(" + (1 + 0.31 * Math.sin(Math.PI * p)) + ")";
                letter.style.webkitTextStrokeWidth = 0.06 * p + "em";
                letter.style.opacity = String(0.52 + 0.48 * p);
              });
            }
          if (wall) continue;
          row.style.opacity = String(alpha);
          row.style.transform =
            "translate(-50%,-50%) translate(" +
            x +
            "em," +
            (y * appearance.lineSpacing) / 116 +
            "em) scale(" +
            scale +
            ")";
        }
        return frame.playback === "playing" && frame.rate > 0;
      },
      {
        now: () => performance.now(),
        request: (cb) => requestAnimationFrame(cb),
        cancel: (id) => cancelAnimationFrame(id),
      },
    );
  }, [
    words,
    cues,
    turns,
    poster,
    h,
    rows,
    w,
    font,
    rate,
    sample,
    activeWord,
    reduced,
    power,
    speed,
    wall,
    slot,
    butter,
    curved,
    appearance.lineSpacing,
    appearance.font,
    appearance.weight,
    appearance.letterSpacing,
    frequency,
  ]);
  return (
    <div
      ref={root}
      className="kinetic"
      data-design={design}
      data-density={density(compact, viewport)}
      aria-label={current!.text}
      style={{
        fontSize: font,
        height: h,
        translate: "0 " + (compact ? 0 : vertical) + "%",
      }}
    >
      {rows.map(({ index, items, order }) => {
        const labels = items.map((word, j) => {
          const icon =
            frequency === "off"
              ? ""
              : word.emoji ||
                (slot ? ["✦", "❖", "✶", "◈"][(index + j) % 4] : "");
          if (wall)
            return (
              <span key={index + j} className="kin-label">
                <b>
                  {graphemes(word.text).map((g) => (
                    <i key={g.index}>{g.text}</i>
                  ))}
                  {icon && <span className="kin-icon">{icon}</span>}
                </b>
              </span>
            );
          return (
            <span key={index + j} className="kin-label">
              {!reduced && (curved || butter || slot)
                ? graphemes(word.text).map((g) => <i key={g.index}>{g.text}</i>)
                : word.text}
              {icon && <span className="kin-icon">{icon}</span>}
            </span>
          );
        });
        const split = Math.ceil(items.length / 2);
        return (
          <div
            key={wall ? order : index}
            className="kin-row"
            data-icons={frequency !== "off"}
            data-layout={
              wall ? (items.length === 1 ? 0 : Math.abs(order % 2)) : undefined
            }
            data-count={wall ? items.length : undefined}
            style={
              wall && order % 2 && items.length > 1
                ? {
                    gridTemplateRows:
                      "repeat(" + (items.length - 1) + ",minmax(0,1fr))",
                  }
                : undefined
            }
            aria-hidden="true"
          >
            {butter && items.length > 4 ? (
              <>
                <div>{labels.slice(0, split)}</div>
                <div>{labels.slice(split)}</div>
              </>
            ) : (
              labels
            )}
          </div>
        );
      })}
    </div>
  );
}
