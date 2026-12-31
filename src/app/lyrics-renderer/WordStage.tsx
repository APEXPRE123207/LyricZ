import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { easeOutCubic, runAnimation, unit } from "./animation";
import { useStageOptions } from "./options";
import { density } from "./scene";
import {
  arrival,
  starPath,
  wordScore,
  type Point,
  type Word,
} from "./wordPath";
import type { RendererProps } from "./types";
import "./wordStage.css";

function drawSky(
  canvas: HTMLCanvasElement,
  words: Word[],
  points: Point[],
  origin: Point,
  accent: string,
  amount: number,
  speed: number,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return undefined;
  const ratio = Math.min(2, devicePixelRatio, Math.sqrt(2600000 / (w * h)));
  const width = Math.round(w * ratio),
    height = Math.round(h * ratio);
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const scale = Math.max(0.74, Math.min(1.95, h / 315));
  const dust = Array.from({ length: 36 + amount * 2 }, (_, i) => [
    w * ((i * 0.75487766) % 1),
    h * ((i * 0.56984029) % 1),
  ]);
  const xy = ({ x, y }: Point) => ({ x: x * w, y: y * h });
  const nodes = points.map(xy);
  const first = xy(origin);
  return (now: number, reduced: boolean) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#fff";
    dust.forEach(([x, y], i) => {
      ctx.globalAlpha =
        0.34 + 0.23 * Math.sin(i + (reduced ? 0 : now * 0.0017));
      const size = scale * (0.85 + (i % 3) * 0.55);
      ctx.fillRect(x, y, size, size);
    });
    nodes.forEach(({ x, y }, i) => {
      const a = nodes[i - 1] ?? first;
      const elapsed = now - words[i].start;
      const u = reduced
        ? 1
        : i === 0
          ? unit(
              elapsed /
                Math.min(145, (words[i].end - words[i].start) * 0.4 || 1),
            )
          : arrival(words, i, now, speed);
      if (u <= 0) return;
      const px = a.x + (x - a.x) * u,
        py = a.y + (y - a.y) * u;
      const flare =
        reduced || u < 1
          ? 0
          : Math.exp(
              -Math.max(
                0,
                elapsed -
                  (i === 0
                    ? Math.min(145, (words[i].end - words[i].start) * 0.4)
                    : 0),
              ) / 185,
            );
      const line = ctx.createLinearGradient(a.x, a.y, px, py);
      line.addColorStop(0, accent);
      line.addColorStop(1, u < 1 ? "#fff" : accent);
      ctx.globalAlpha = u < 1 ? 0.94 : 0.38 + flare * 0.5;
      ctx.strokeStyle = line;
      ctx.lineWidth = scale * (u < 1 ? 2.2 : 1.35);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(px, py);
      ctx.stroke();
      const radius = scale * (u < 1 ? 16 : 14 + flare * (32 + amount * 0.28));
      const glow = ctx.createRadialGradient(px, py, 0, px, py, radius);
      glow.addColorStop(0, "white");
      glow.addColorStop(0.18, accent);
      glow.addColorStop(1, "transparent");
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = glow;
      ctx.fillRect(px - radius, py - radius, 2 * radius, 2 * radius);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(flare * 0.64);
      ctx.fillStyle = "white";
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (let k = 0; k < 16; k++) {
        const angle = (k * Math.PI) / 8;
        const r =
          scale *
          (k % 2
            ? 1.6 + flare * 1.6
            : k % 4
              ? 2 + flare * 11
              : 7 + flare * (22 + amount * 0.12));
        ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  };
}

export function WordStage({
  current,
  next,
  annotations,
  viewport,
  appearance,
  reduced,
  sample,
  compact,
  sky,
}: RendererProps & { sky: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const options = useStageOptions();
  const { amount, speed, size } = appearance;
  const words = useMemo(
    () =>
      current
        ? wordScore(current, next?.startMs, annotations.get(current.id) ?? [])
        : [],
    [current, next, annotations],
  );
  const w = viewport.width || 480,
    h = viewport.height || 260;
  const capacity = sky ? (h < 160 ? 4 : 9) : compact ? 6 : 10;
  const pages = useMemo(() => {
    const count = Math.ceil(words.length / capacity);
    const length = Math.ceil(words.length / Math.max(count, 1));
    return Array.from({ length: count }, (_, i) => {
      const list = words.slice(i * length, (i + 1) * length);
      const plan = starPath(list.length, (current?.id ?? 0) * 97 + i, w / h);
      return { list, ...plan };
    });
  }, [words, capacity, current, w, h]);

  useLayoutEffect(() => {
    const root = host.current;
    if (!root || !pages.length) return;
    const groups = Array.from(
      root.querySelectorAll<HTMLElement>(".word-group"),
    );
    const labels = groups.map((g) =>
      Array.from(g.querySelectorAll<HTMLElement>(".word-label")),
    );
    const canvas = root.querySelector("canvas");
    const tint = getComputedStyle(root)
      .getPropertyValue("--lyric-accent")
      .trim();
    const accent = /^#[a-f0-9]{6}$/i.test(tint) ? tint : "#bfe7ff";
    let group = -1,
      draw: ReturnType<typeof drawSky> | undefined;
    let last = -Infinity;
    const limit =
      options.rate === "Adaptive" ? 0 : options.rate === "30 FPS" ? 31 : 48;
    function paint(now: number) {
      if (document.hidden) return false;
      if (now - last < limit) return true;
      last = now;
      const frame = sample(now);
      const t = frame.position;
      let page = 0;
      while (page + 1 < pages.length && t >= pages[page + 1].list[0].start)
        page++;
      const { list, path, origin } = pages[page];
      if (page !== group) {
        group = page;
        groups.forEach((g, i) => (g.hidden = i !== page));
        if (canvas)
          draw = drawSky(canvas, list, path, origin, accent, amount, speed);
        // Fit actual font metrics, including emoji and very long words.
        const g = groups[page];
        if (!sky) {
          g.style.fontSize = "";
          for (const el of labels[page]) el.style.transform = "none";
          const ratio = Math.min(
            1,
            (root!.clientHeight * 0.94) / Math.max(1, g.scrollHeight),
            g.clientWidth / Math.max(1, g.scrollWidth),
          );
          if (ratio < 1) g.style.fontSize = ratio + "em";
        } else {
          for (const el of labels[page]) {
            el.style.fontSize = "";
            const fit = Math.min(
              1,
              el.clientWidth / Math.max(1, el.scrollWidth),
            );
            if (fit < 1) el.style.fontSize = fit + "em";
          }
        }
      }
      if (draw) {
        try {
          draw(t, reduced);
        } catch {
          // A failed effects layer must never stop the timed DOM labels.
          draw = undefined;
        }
      }
      const end = list[list.length - 1].end;
      const exit =
        reduced ||
        (page === pages.length - 1 &&
          current?.endMs == null &&
          next?.startMs == null)
          ? 0
          : unit(
              1 - (end - t) / Math.min(160, (end - list[0].start) * 0.13 || 1),
            );
      labels[page].forEach((el, i) => {
        const { start, end: until } = list[i];
        const active = t >= start && t < until;
        const span = Math.min(
          23000 / speed,
          Math.max(70, (until - start) * 0.65),
        );
        const enter = reduced ? 1 : easeOutCubic(1 + (t - start) / span);
        const power = reduced ? 0 : amount / 100;
        const phase = unit((t - start) / Math.max(1, until - start));
        const lift = Math.sin(Math.PI * phase) * power;
        const glow = reduced ? 0 : enter * (1 - phase);
        const settle = reduced ? 1 : easeOutCubic((t - until) / 260);
        const alpha = sky
          ? t < start && !reduced
            ? 0
            : reduced
              ? 0.85
              : (0.45 + 0.55 * easeOutCubic((t - start) / 90)) *
                (1 - 0.27 * settle)
          : (0.065 + 0.935 * enter) * (reduced ? 1 : 1 - 0.3 * settle);
        el.style.opacity = String(alpha * (1 - exit * 0.75));
        el.style.transform = sky
          ? "translateX(-50%)"
          : "translateY(" +
            (((1 - enter) * 0.36 - exit * 0.33) * power - 0.085 * lift) +
            "em) perspective(9em) rotateX(" +
            (1 - enter) * -42 * power +
            "deg) scale(" +
            (1 + 0.04 * lift) +
            ")";
        el.style.color = active ? "var(--lyric-highlight)" : "inherit";
        el.style.textShadow =
          glow > 0.01
            ? "0 0 " +
              (0.12 + glow * 0.25) +
              "em color-mix(in srgb, var(--lyric-accent) 52%, transparent),0 2px 6px #000"
            : "0 2px 6px #000";
      });
      return !reduced && frame.playback === "playing" && frame.rate > 0;
    }
    let stop: (() => void) | undefined;
    function resume() {
      stop?.();
      last = -Infinity;
      if (!document.hidden)
        stop = runAnimation(paint, {
          now: () => performance.now(),
          request: (cb) => requestAnimationFrame(cb),
          cancel: (id) => cancelAnimationFrame(id),
        });
    }
    function restored() {
      group = -1;
      resume();
    }
    canvas?.addEventListener("contextrestored", restored);
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      stop?.();
      canvas?.removeEventListener("contextrestored", restored);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [
    pages,
    current,
    next,
    sample,
    sky,
    reduced,
    amount,
    speed,
    options.rate,
    options.active,
    appearance,
  ]);
  const font =
    Math.min(h * (sky ? 0.104 : 0.178), w * (sky ? 0.055 : 0.074)) *
    Math.pow(size / 32, 0.65);
  return (
    <div
      ref={host}
      data-design={sky ? "constellation" : "ship"}
      data-density={density(compact, viewport)}
      role="group"
      className={sky ? "word-stage sky-stage" : "word-stage ship-stage"}
      aria-label={current?.text}
      style={
        {
          height: h * (compact ? 0.84 : sky ? 1 : 0.86),
          fontSize: Math.max(11, font),
          translate: "0 " + (compact ? 0 : (h * options.vertical) / 100) + "px",
        } as CSSProperties
      }
    >
      {sky && <canvas aria-hidden="true" />}
      {pages.map(({ list, path, cols, rows }, i) => (
        <div
          key={i}
          className="word-group"
          dir="auto"
          style={
            sky
              ? {
                  fontSize:
                    Math.min(1, (h * 0.235) / rows / Math.max(11, font)) + "em",
                }
              : undefined
          }
        >
          {list.map((word, j) => (
            <span
              key={j}
              className="word-label"
              style={
                sky
                  ? {
                      left: path[j].x * 100 + "%",
                      top: path[j].y * 100 + "%",
                      width: 72 / cols + "%",
                    }
                  : undefined
              }
            >
              {word.text}
              {word.emoji && (
                <span className="lyric-emoji" aria-hidden="true">
                  {word.emoji}
                </span>
              )}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
