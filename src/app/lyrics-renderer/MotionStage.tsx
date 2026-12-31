import { density } from "./scene";
import { type ReactNode, useMemo, useRef, useLayoutEffect } from "react";
import { runAnimation, unit } from "./animation";
import { wordScore } from "./wordPath";
import { graphemes } from "./segments";
import { routeCapacity, routes, typedCount } from "./routes";
import { useStageOptions } from "./options";
import type { RendererProps } from "./types";
import "./motion.css";

export function MotionStage({
  staticText,
  current,
  next,
  document: doc,
  annotations,
  sample,
  design,
  appearance,
  palette,
  viewport,
  reduced,
  compact,
}: RendererProps & { design: string; staticText: ReactNode }) {
  const silk = design === "silk",
    code = design.startsWith("codestyle") || silk,
    visual = design === "codestyle-visual" || silk;
  const painter = useRef<ReturnType<typeof routes>>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const { vertical, rate, active } = useStageOptions();
  const { size, amount, speed, frequency } = appearance;
  const h = viewport.height || 260,
    w = viewport.width || 460;
  const height = h * 0.84;
  const score = useMemo(
    () =>
      wordScore(current!, next?.startMs, annotations.get(current!.id) ?? []),
    [current, next, annotations],
  );
  const letters = useMemo(
    () => score.map((word) => graphemes(word.text)),
    [score],
  );

  const numbered = useMemo(
    () => (code ? doc.lines.filter((l) => !l.gap && l.text.trim()) : []),
    [code, doc],
  );
  const lineNo = numbered.findIndex((l) => l.id === current!.id) + 1;
  const history = numbered.slice(
    Math.max(0, lineNo - 1 - (silk ? 1 : 3)),
    Math.max(0, lineNo - 1),
  );
  useLayoutEffect(() => {
    const el = root.current!;
    const canvas = el.querySelector("canvas");
    painter.current = canvas
      ? routes(
          canvas,
          score,
          design === "web",
          current!.id,
          amount,
          speed,
          size,
        )
      : undefined;
  }, [
    score,
    current,
    design,
    amount,
    speed,
    size,
    height,
    w,
    reduced,
    palette?.accent,
    active,
    appearance.font,
    appearance.weight,
    appearance.color,
    appearance.colorMode,
  ]);
  useLayoutEffect(() => {
    const el = root.current!;
    const draw = painter.current;
    const silkWords = Array.from(
      el.querySelectorAll<HTMLElement>(".silk-word"),
    );
    const labels = Array.from(
      el.querySelectorAll<HTMLElement>(".type-word>span"),
    );
    const row = el.querySelector<HTMLElement>(".type-row");
    if (row) {
      row.style.fontSize = "";
      const past = row.querySelector<HTMLElement>(".type-past")!;
      const rows = Array.from(past.children) as HTMLElement[];
      rows.forEach((child) => (child.hidden = false));
      if (!silk)
        for (const child of rows) {
          if (row.offsetHeight <= height * 0.92) break;
          child.hidden = true;
        }
      for (
        let step = 1;
        step <= 15 && row.offsetHeight > height * (silk ? 0.68 : 0.9);
        step++
      )
        row.style.fontSize = Math.pow(0.86, step) + "em";
      if (silk) past.style.maxWidth = el.clientWidth * 0.91 + "px";
      const available =
        (height - row.offsetHeight) / 2 - row.offsetHeight * 0.08;
      if (silk)
        for (const child of rows) {
          if (past.offsetHeight <= available) break;
          child.hidden = true;
        }
    }
    const still = el.querySelector<HTMLElement>(".motion-static");
    if (still) {
      still.style.fontSize = "";
      for (let i = 1; i <= 12 && still.offsetHeight > height * 0.94; i++)
        still.style.fontSize = 0.7 * 0.85 ** i + "em";
    }
    let last = -Infinity,
      stop: (() => void) | undefined;
    const interval = rate === "20 FPS" ? 48 : rate === "30 FPS" ? 31 : 0;
    function paint(t: number) {
      if (t - last < interval) return true;
      last = t;
      const frame = sample(t);
      const ms = frame.position;
      if (draw) draw(ms, reduced);
      if (row) {
        const enter = reduced
          ? 1
          : unit(((ms - score[0].start) * speed) / 28000);
        if (silk) {
          silkWords.forEach((label, i) => {
            const word = score[i],
              span = Math.max(
                1,
                Math.min(39000 / speed, (word.end - word.start) * 0.75),
              );
            const focus = reduced ? 1 : unit((ms - word.start) / span + 0.28);
            const soft = (1 - focus) ** 2;
            const blur = soft * (0.15 + amount * 0.0035);
            label.style.opacity = String(1 - soft);
            label.style.filter = blur > 0.002 ? "blur(" + blur + "em)" : "none";
          });
        } else {
          row.style.translate = "0 " + (1 - enter) ** 3 * 0.48 + "em";
          row.style.setProperty("--slide", String(1 - enter));
        }
        let cursor = 0;
        labels.forEach((label, i) => {
          const count = typedCount(
            score[i],
            letters[i].length,
            ms,
            speed,
            reduced,
          );
          if (ms >= score[i].start) cursor = i;
          if (label.dataset.count === String(count)) return;
          label.dataset.count = String(count);
          const end = letters[i][count]?.index ?? score[i].text.length;
          label.children[0].textContent = score[i].text.slice(0, end);
          label.children[1].textContent = score[i].text.slice(end);
          label.parentElement!.toggleAttribute("data-show", count > 0);
        });
        labels.forEach((label, i) =>
          label.toggleAttribute(
            "data-cursor",
            i === cursor &&
              !reduced &&
              (ms - score[i].start < 420 ||
                frame.playback !== "playing" ||
                (ms - score[i].start) % 850 < 545),
          ),
        );
      }
      return !reduced && frame.playback === "playing" && frame.rate > 0;
    }
    let visible = true;
    function refresh() {
      stop?.();
      last = -Infinity;
      if (visible && !document.hidden)
        stop = runAnimation(paint, {
          now: () => performance.now(),
          request: (cb) => requestAnimationFrame(cb),
          cancel: (id) => cancelAnimationFrame(id),
        });
    }
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      refresh();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      io.disconnect();
      stop?.();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [
    palette?.accent,
    active,
    silk,
    score,
    current,
    letters,
    sample,
    reduced,
    design,
    height,
    w,
    size,
    speed,
    amount,
    rate,
    appearance,
  ]);
  const staticLong =
    reduced && score.length > routeCapacity(w * 0.86, design === "web");
  return (
    <div
      className="motion-stage"
      data-design={design}
      data-density={density(compact, viewport)}
      aria-label={current!.text}
      ref={root}
      style={{
        height,
        fontSize: Math.min(
          size * (silk ? 1.55 : 1.2),
          w / (silk ? 11 : 19),
          height / (silk ? 6.8 : 8.4),
        ),
        translate: "0 " + (compact ? 0 : vertical) + "%",
      }}
    >
      {staticLong && (!code || silk) ? (
        <div className="motion-static">{staticText}</div>
      ) : code && score.length ? (
        <div
          className="type-row"
          key={current!.id}
          dir={silk ? "auto" : "ltr"}
          style={{
            textShadow:
              "0 0 " +
              (0.06 + amount * 0.003) +
              "em color-mix(in srgb,var(--lyric-accent) 40%,transparent)",
          }}
        >
          <div className="type-past" aria-hidden="true">
            {history.map((line, j) => (
              <div key={line.id}>
                {!silk && (
                  <span className="editor-num">
                    {lineNo - history.length + j}
                  </span>
                )}
                <span dir="auto">{line.text}</span>
              </div>
            ))}
          </div>
          <div className="editor-line" dir="auto">
            {!silk && (
              <span aria-hidden="true" className="editor-num">
                {lineNo}
              </span>
            )}
            {staticLong
              ? staticText
              : score.map((word, i) =>
                  silk ? (
                    <span key={i}>
                      {i ? " " : ""}
                      <span className="silk-word">
                        {frequency !== "off" && word.emoji && (
                          <i>{word.emoji}</i>
                        )}
                        {word.text}
                      </span>
                    </span>
                  ) : (
                    <span key={i}>
                      {i > 0 ? " " : ""}
                      <span className="type-word">
                        {visual && word.emoji && frequency !== "off" && (
                          <i aria-hidden="true">{word.emoji}</i>
                        )}
                        <span>
                          <b />
                          <b>{word.text}</b>
                        </span>
                      </span>
                    </span>
                  ),
                )}
          </div>
        </div>
      ) : (
        <canvas aria-hidden="true" />
      )}
    </div>
  );
}
