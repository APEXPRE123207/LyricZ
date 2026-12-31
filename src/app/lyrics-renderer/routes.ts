import { unit } from "./animation.ts";
import type { Word } from "./wordPath.ts";
import { focusAt } from "./kinetic.ts";

const tau = 2 * Math.PI;
export function nodeLayout(count: number, web: boolean, seed: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle =
      (tau * i) / count - Math.PI / 2 + (count === 2 ? Math.PI / 2 : 0);
    const side = (i + seed) % 2 ? 1 : -1;
    return web
      ? { x: 0.5 + 0.31 * Math.cos(angle), y: 0.5 + 0.32 * Math.sin(angle) }
      : {
          x: (i + 0.5) / count,
          y: 0.5 + side * (0.22 + 0.08 * Math.sin(i * 8 + seed)),
        };
  });
}
export function routeCapacity(width: number, web: boolean) {
  return Math.min(web ? 12 : 10, Math.max(4, Math.floor(width / 60)));
}
// The tip moves throughout a cue. Start the next offshoot before its lyric.
export function trailPhase(word: Word, ms: number, speed: number) {
  const u = unit((ms - word.start) / Math.max(1, word.end - word.start));
  // Monotone, with fixed endpoints even for fast playback.
  return u + ((speed - 100) / 250) * u * (1 - u);
}
export function routes(
  canvas: HTMLCanvasElement,
  words: Word[],
  web: boolean,
  seed: number,
  amount: number,
  speed: number,
  size: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx || !words.length) return;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const d = Math.min(2, window.devicePixelRatio, 2200 / w, 1400 / h);
  if (canvas.width !== Math.round(w * d)) canvas.width = Math.round(w * d);
  if (canvas.height !== Math.round(h * d)) canvas.height = Math.round(h * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  const css = getComputedStyle(canvas),
    accent = css.getPropertyValue("--lyric-accent").trim() || "#92efe4",
    ink = css.color;
  const pen = Math.max(0.85, Math.min(w, h) / 350);
  ctx.lineWidth = pen;
  ctx.lineCap = "round";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  const limit = routeCapacity(w, web);
  const chunk = Math.ceil(words.length / Math.ceil(words.length / limit));
  const pages = Array.from(
    { length: Math.ceil(words.length / chunk) },
    (_, n) => {
      const group = words.slice(n * chunk, (n + 1) * chunk);
      const pts = nodeLayout(group.length, web, seed + n);
      return group.map((word, i) => {
        const { x, y } = pts[i];
        const gap = web
          ? Math.min(0.32, 1.62 / group.length)
          : Math.min(0.67, 1.72 / group.length);
        return {
          word,
          x: x * w,
          y: y * h,
          max:
            w *
            Math.min(
              gap,
              1.9 * Math.min(x, 1 - x) + (web ? 0 : 0.38 / group.length),
            ),
          side: y < 0.5 ? -1 : 1,
        };
      });
    },
  );
  const font = Math.min(size * 1.14, w / 13, h / 9.5);
  const face = css.fontWeight + " " + font + "px " + css.fontFamily;
  function stem(x: number) {
    return (
      h *
      (0.5 +
        0.055 *
          Math.sin((x / w) * tau * 2.35 + seed) *
          Math.sin((Math.PI * x) / w))
    );
  }
  function spider(time: number, pulse: number) {
    const c = ctx!;
    c.save();
    c.translate(w / 2, h / 2);
    const scale = Math.min(w, h) * 0.0038;
    c.scale(scale, scale);
    c.rotate(0.055 * Math.sin(time * 2));
    c.fillStyle = ink;
    c.strokeStyle = ink;
    c.globalAlpha = 0.96;
    for (const s of [-1, 1]) {
      c.save();
      c.scale(s, 1);
      for (let j = 0; j < 4; j++) {
        const bend = Math.sin(time * 3 + j + s) * 2 + 4 * pulse;
        const knee = [-16, -8, 6, 13][j],
          tip = [-45, -30, 23, 43][j];
        c.beginPath();
        c.moveTo(3, -5 + j * 2);
        c.quadraticCurveTo(14, knee * 0.76, 30 - j * 2, knee);
        c.quadraticCurveTo(
          36 - j * 2 + bend,
          tip * 0.78,
          24 - j * 2 + bend,
          tip,
        );
        c.quadraticCurveTo(33 - j * 2 + bend, tip * 0.74, 28 - j * 2, knee + 2);
        c.lineTo(3, -2 + j * 2);
        c.fill();
      }
      c.restore();
    }
    c.beginPath();
    c.ellipse(0, -7, 6, 7, 0, 0, tau);
    c.fill();
    c.beginPath();
    c.moveTo(0, 28);
    c.bezierCurveTo(-23, -16, 23, -16, 0, 28);
    c.fill();
    c.fillStyle = accent;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(3, 6);
    c.lineTo(0, 15);
    c.lineTo(-3, 6);
    c.fill();
    c.restore();
  }
  // Build the curved threads once per group. Only their illumination changes.
  const webs = pages.map((nodes) => {
    if (!web) return [];
    const spokes = nodes.length * Math.ceil(8 / nodes.length);
    const rings = 3 + Math.round(amount / 15);
    function point(i: number, r: number) {
      const a = (tau * i) / spokes - (nodes.length === 2 ? 0 : Math.PI / 2);
      return {
        x: w * (0.5 + 0.31 * r * Math.cos(a)),
        y: h * (0.5 + 0.32 * r * Math.sin(a)),
      };
    }
    return Array.from({ length: spokes }, (_, i) => {
      const strand = new Path2D();
      const end = point(i, 1.12);
      strand.moveTo(w / 2, h / 2);
      strand.lineTo(end.x, end.y);
      for (let k = 1; k <= rings; k++) {
        const r = k / rings,
          a = point(i, r),
          b = point(i + 1, r),
          control = point(i + 0.5, r * (0.79 + 0.028 * Math.sin(i + seed)));
        strand.moveTo(a.x, a.y);
        strand.quadraticCurveTo(control.x, control.y, b.x, b.y);
      }
      return strand;
    });
  });
  const line = new Path2D();
  if (!web) for (let x = 0; x <= w + 3; x += 3) line.lineTo(x, stem(x));
  const widths = new Map<string, number>();
  ctx.font = face;
  return (ms: number, reduced: boolean) => {
    const focus = focusAt(words, ms),
      page = Math.floor(focus / chunk),
      nodes = pages[page],
      index = focus % chunk;
    const now = words[focus];
    const t = reduced ? 0 : ms / 1000;
    const p = reduced ? 1 : trailPhase(now, ms, speed);
    const pulse = reduced ? 0 : Math.sin(Math.PI * p);
    const lit = reduced ? nodes.length - 1 : index;
    ctx.clearRect(0, 0, w, h);
    function dot(x: number, y: number, r: number, alpha: number, color = ink) {
      ctx!.fillStyle = color;
      ctx!.globalAlpha = alpha;
      ctx!.beginPath();
      ctx!.arc(x, y, r, 0, tau);
      ctx!.fill();
    }
    ctx.strokeStyle = ink;
    if (!web) {
      const tip = w * (0.025 + (0.95 * (lit + p)) / nodes.length);
      ctx.globalAlpha = 0.85;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, tip, h);
      ctx.clip();
      ctx.stroke(line);
      ctx.restore();
      dot(tip, stem(tip), pen * 7, 0.17, accent);
      dot(tip, stem(tip), pen * 2.6, 1);
    } else {
      const strands = webs[page];
      const edge = ((lit + p) * strands.length) / nodes.length;
      strands.forEach((strand, i) => {
        const spin = unit(edge - i);
        ctx.globalAlpha = 0.034 + spin * 0.27;
        ctx.stroke(strand);
      });
      if (!reduced) {
        const angle =
          (tau * edge) / strands.length -
          (nodes.length === 2 ? 0 : Math.PI / 2);
        const x = w * (0.5 + 0.31 * Math.cos(angle)),
          y = h * (0.5 + 0.32 * Math.sin(angle));
        dot(x, y, pen * 6, 0.18, accent);
        dot(x, y, pen * 2.25, 0.94);
      }
    }
    nodes.forEach(({ word, x, y, side, max }, i) => {
      if (i > lit + 1) return;
      const active = i === index;
      const lead = i
        ? Math.min(
            54000 / speed,
            (nodes[i - 1].word.end - nodes[i - 1].word.start) * 0.48,
          )
        : 0;
      const elapsed = ms - word.start;
      const reveal = reduced
        ? 1
        : unit(
            (elapsed + lead) /
              Math.max(
                1,
                lead || Math.min(14500 / speed, (word.end - word.start) * 0.32),
              ),
          );
      if (!reveal) return;
      const f = reveal * reveal * (3 - 2 * reveal);
      const sx = web
          ? w / 2
          : w *
            (0.025 +
              (0.95 *
                Math.max(
                  0,
                  i - 0.46 - 0.09 * (0.5 + 0.5 * Math.sin(i * 9 + seed)),
                )) /
                nodes.length),
        sy = web ? h / 2 : stem(sx);
      if (!web && sx > w * (0.025 + (0.95 * (lit + p)) / nodes.length)) return;
      const fade = reduced ? 0 : unit((ms - word.end + 140) / 290);
      const dx = x - sx,
        dy = y - sy;
      const bx = sx + dx * f,
        by = sy + dy * f;
      ctx.globalAlpha = 0.86 - 0.59 * fade;
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      if (web) ctx.lineTo(bx, by);
      else ctx.quadraticCurveTo(sx + dx * 0.28 * f, sy + dy * 0.6 * f, bx, by);
      ctx.stroke();
      if (!web) {
        for (let j = 0; j < Math.round(amount / 33); j++) {
          const q = 0.36 + j * 0.17;
          if (f < q) continue;
          const tx = sx + dx * (0.56 * q + (0.44 * q * q) / f),
            ty = sy + dy * (1.2 * q - (0.2 * q * q) / f);
          ctx.globalAlpha = 0.32 * unit((f - q) * 5) * (1 - 0.6 * fade);
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(
            tx +
              (j % 2 ? 1 : -1) *
                Math.min((0.18 * w) / nodes.length, h * 0.055) *
                f,
            ty + side * h * 0.052 * f,
          );
          ctx.stroke();
        }
      }
      const glow = 1 - 0.64 * fade;
      dot(bx, by, pen * (7 + 6 * pulse * Number(active)), glow * 0.2, accent);
      dot(bx, by, pen * (3.5 - 1.5 * fade), glow, ink);
      if (i > lit) return;
      const label = (word.emoji ? word.emoji + " " : "") + word.text;

      if (!widths.has(label)) widths.set(label, ctx.measureText(label).width);
      const width = Math.min(max, widths.get(label)!);
      const px = Math.min(w - width / 2 - 2, Math.max(width / 2 + 2, x));
      const py = Math.max(
        font * 0.6,
        Math.min(h - font * 0.6, y + side * (font * 0.78 + pen * 4)),
      );
      ctx.globalAlpha =
        (1 - 0.56 * fade) * (reduced ? 1 : unit(0.35 + elapsed / 80));
      ctx.fillStyle = ink;
      ctx.shadowColor = accent;
      ctx.shadowBlur = i === lit ? Math.min(10, font * 0.29) : 0;
      ctx.fillText(label, px, py, max);
      ctx.shadowBlur = 0;
    });
    if (web) spider(t, pulse);
  };
}
export function typedCount(
  word: Word,
  length: number,
  ms: number,
  speed: number,
  reduced: boolean,
) {
  if (reduced) return length;
  if (ms < word.start) return 0;
  const span = Math.max(
    1,
    Math.min((10700 * length) / speed, (word.end - word.start) * 0.76),
  );
  return Math.min(length, 1 + Math.floor((length * (ms - word.start)) / span));
}
