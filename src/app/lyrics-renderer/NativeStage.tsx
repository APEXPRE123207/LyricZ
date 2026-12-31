import { useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { runAnimation, unit } from "./animation";
import { density } from "./scene";
import { useStageOptions } from "./options";
import { wordScore } from "./wordPath";
import { travelProgress, walkPainter } from "./walk";
import type { RendererProps } from "./types";
import "./native.css";

function elapsed(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
function Wave() {
  return (
    <span className="ns-wave" aria-hidden="true">
      {[6, 12, 19, 11, 16, 8, 5].map((n, i) => (
        <i key={i} style={{ height: n / 20 + "em" }} />
      ))}
    </span>
  );
}
export function NativeStage({
  design,
  document: doc,
  current,
  annotations,
  sample,
  appearance,
  compact,
  viewport,
  reduced,
}: RendererProps & { design: string }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<ReturnType<typeof walkPainter>>(undefined);
  const { vertical, rate } = useStageOptions();
  const { amount, speed } = appearance;
  const lines = useMemo(
    () =>
      doc.lines.filter((l) => !l.gap && l.text.trim() && l.startMs !== null),
    [doc],
  );
  const index = Math.max(
    0,
    lines.findIndex((l) => l.id === current!.id),
  );
  const track = doc.track;
  const artist = track?.artist || "Lyricz";
  const title = track?.title || "Now playing";
  const chat = design === "native-design",
    money = design.endsWith("money"),
    map = design.endsWith("map"),
    notice = design.endsWith("notifications");
  const w = viewport.width || 460,
    h = viewport.height || 260;
  const height = Math.min(h * 0.88, map ? w * 0.96 : Infinity, 780);
  const mini = height < 166 || w < 260;
  const font = Math.min(
    appearance.size * 0.85,
    w / 16,
    height / (mini ? 6.8 : 10.8),
  );
  const start = current!.startMs ?? 0;
  const score = useMemo(
    () =>
      wordScore(
        current!,
        lines[index + 1]?.startMs,
        annotations.get(current!.id) ?? [],
      ),
    [current, lines, index, annotations],
  );
  const history = lines.slice(
    Math.max(0, index - (mini ? 1 : chat ? 5 : 3)),
    index + 1,
  );
  const now = new Date();
  const stamp = now.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const [weekday, day] = [
    now.toLocaleDateString([], { weekday: "short" }),
    now.getDate(),
  ];
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const surface = canvas.current;
    if (surface) {
      const cw = Math.round(
        Math.min(1600, Math.max(1, surface.clientWidth * 1.5)),
      );
      if (surface.width !== cw) surface.width = cw;
      const ch = Math.round(
        Math.min(1200, Math.max(1, surface.clientHeight * 1.5)),
      );
      if (surface.height !== ch) surface.height = ch;
      painter.current ??= walkPainter(surface);
    }
    const labels = el.querySelectorAll<HTMLElement>(".ns-word");
    const passage = el.querySelector<HTMLElement>(".ns-current");
    if (passage) {
      passage.style.removeProperty("font-size");
      const limit = height * (map ? 0.21 : mini ? 0.56 : 0.4);
      if (passage.offsetHeight > limit)
        passage.style.fontSize =
          Math.max(0.47, limit / passage.offsetHeight) + "em";
    }
    const clock = el.querySelector<HTMLElement>(".ns-clock");
    let clockMinute = -1;
    const duration = track?.durationMs || lines.at(-1)?.endMs || 1;
    const span = Math.max(
      1,
      Math.min(
        lines[index + 1]?.startMs ?? Infinity,
        current!.endMs ?? lines[index + 1]?.startMs ?? start + 3200,
      ) - start,
    );
    let last = -Infinity,
      prior = -1;
    return runAnimation(
      (time) => {
        if (document.hidden) return true;
        if (
          time - last <
          (rate === "20 FPS" ? 48 : rate === "30 FPS" ? 31 : map ? 0 : 14)
        )
          return true;
        last = time;
        const frame = sample(time);
        const phase = reduced
          ? 1
          : map
            ? travelProgress(frame.position - start, span, speed)
            : unit(((frame.position - start) * speed) / 42500);
        const eased = reduced
          ? 1
          : map
            ? unit((frame.position - start) / 180)
            : 1 - (1 - phase) ** 3;
        if (phase !== prior) {
          prior = phase;
          el.style.setProperty("--enter", String(eased));
          el.style.setProperty(
            "--rise",
            (1 - eased) * (0.6 + amount * 0.024) + "em",
          );
          if (surface)
            painter.current?.(index, lines.length, phase, amount / 100);
        }
        if (clock && Math.floor(Date.now() / 60000) !== clockMinute) {
          clockMinute = Math.floor(Date.now() / 60000);
          const timeText = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          });
          if (clock.textContent !== timeText) clock.textContent = timeText;
        }
        if (notice)
          el.style.setProperty(
            "--song",
            unit(frame.mediaPosition / duration) * 360 + "deg",
          );
        labels.forEach((label, j) => {
          const word = score[j];
          const p = reduced
            ? 1
            : unit(((frame.position - word.start) * speed) / 13000);
          label.toggleAttribute(
            "data-now",
            !reduced &&
              frame.position >= word.start &&
              frame.position < word.end,
          );
          label.style.opacity = String(chat ? p : 0.65 + 0.35 * p);
          label.style.transform = chat
            ? "translateY(" + 0.45 * (1 - p) ** 2 + "em)"
            : "none";
        });
        return frame.playback === "playing" && frame.rate > 0;
      },
      {
        now: () => performance.now(),
        request: (cb) => requestAnimationFrame(cb),
        cancel: (id) => cancelAnimationFrame(id),
      },
    );
  }, [
    current,
    height,
    w,
    rate,
    mini,
    index,
    lines,
    amount,
    speed,
    start,
    score,
    sample,
    chat,
    map,
    notice,
    track,
    reduced,
    font,
  ]);
  const text = score.map((word, j) => (
    <span key={j}>
      {j > 0 ? " " : ""}
      <span className="ns-word">
        {word.text}
        {word.emoji && <span>{word.emoji}</span>}
      </span>
    </span>
  ));
  const line = (i: number) => (i === index ? text : lines[i].text);
  const entries = history.map((_, j) => index - history.length + j + 1);
  const progress = unit(start / (track?.durationMs || 1));
  return (
    <div
      ref={root}
      data-design={design}
      data-density={density(compact, viewport)}
      data-mini={mini}
      className="native-scene"
      aria-label={current!.text}
      style={
        {
          height,
          maxWidth: map ? height * 1.9 : undefined,
          fontSize: font,
          translate: "0 " + (compact ? 0 : vertical) + "%",
          "--song": progress * 360 + "deg",
        } as CSSProperties
      }
    >
      {chat && (
        <div className="ns-thread">
          <div className="ns-caption">
            {artist} · {elapsed(start)}
          </div>
          {entries.map((i) => (
            <div
              key={lines[i].id}
              className={"ns-bubble " + (i === index ? "ns-current" : "")}
              data-right={Math.floor((i + 1) / 2) % 2 === 1}
              dir="auto"
            >
              {line(i)}
            </div>
          ))}
          <div className="ns-read">
            {Math.floor((index + 1) / 2) % 2 === 1 ? "Delivered" : "Read"}
          </div>
        </div>
      )}
      {money && (
        <div className="ns-ledger">
          <div className="ns-heading">
            <Wave /> Lyricz Cash <small>SIMULATED</small>
          </div>
          {entries.reverse().map((i) => (
            <div
              data-out={i % 2 === 1}
              className={"ns-payment " + (i === index ? "ns-current" : "")}
              key={lines[i].id}
            >
              <span className="ns-coins">{i % 2 ? "↗" : "↙"}</span>
              <div>
                <small>
                  {i % 2 ? "Sent to" : "From"} {artist} ·{" "}
                  {elapsed(lines[i].startMs ?? 0)}
                </small>
                <div dir="auto">{line(i)}</div>
              </div>
              <b>
                {i % 2 ? "−" : "+"}$
                {lines[i].text.trim().split(/\s+/u).length.toFixed(2)}
              </b>
            </div>
          ))}
        </div>
      )}
      {map && (
        <div className="ns-map">
          <canvas ref={canvas} aria-hidden="true" />
          <div className="ns-compass" aria-hidden="true">
            <svg viewBox="0 0 32 32">
              <path fill="#ff596a" d="M16 3L21 16H11Z" />
              <path fill="white" d="M16 29L11 16H21Z" />
            </svg>
          </div>
          <div className="ns-stop">
            <div className="ns-pin-label ns-current" dir="auto">
              {text}
            </div>
            <span className="ns-pin" aria-hidden="true" />
          </div>
        </div>
      )}
      {notice && (
        <div className="ns-lock">
          <div className="ns-widgets">
            <div className="ns-date">
              {weekday}
              <b>{day}</b>
            </div>
            <div className="ns-clock">{stamp}</div>
            <div className="ns-ring">
              <Wave />
            </div>
          </div>
          <div className="ns-stack">
            {entries.reverse().map((i, j) => (
              <div
                key={lines[i].id}
                className={"ns-note " + (i === index ? "ns-current" : "")}
                style={{ "--depth": j } as CSSProperties}
              >
                <div className="ns-app">
                  <Wave />
                </div>
                <div>
                  <small>{j === 0 ? artist : title}</small>
                  <div dir="auto">{line(i)}</div>
                </div>
                <time>{j === 0 ? "now" : elapsed(lines[i].startMs ?? 0)}</time>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
