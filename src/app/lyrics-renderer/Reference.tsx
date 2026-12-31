import { useStageOptions } from "./options";
import { routes } from "./routes";
import { particles } from "./particles";
import { density, stageLayout } from "./scene";
import { useLayoutEffect, useMemo, useRef } from "react";
import type { Annotation, Line } from "../../platform/lyrics";
import {
  wordArrival,
  lineMotion,
  runAnimation,
  trackMotion,
  transitionProgress,
  wordEmphasis,
} from "./animation";
import { segmentLine, graphemes } from "./segments";
import type { CSSProperties } from "react";
import { Decor } from "./Decor";
import { WordStage } from "./WordStage";
import { productionStyles, referenceStyle } from "./registry";
import type { Renderer, RendererProps } from "./types";

const empty: readonly Annotation[] = [];

function Text({
  line,
  annotations,
  active = -1,
  kinetic = false,
}: {
  line: Line;
  annotations: readonly Annotation[];
  active?: number;
  kinetic?: boolean;
}) {
  const segments = useMemo(() => {
    const parts = segmentLine(line, annotations);
    const grouped: typeof parts = [];
    for (const part of parts) {
      const last = grouped.at(-1);
      if (last && last.tokenIndex === part.tokenIndex && !last.emoji)
        grouped[grouped.length - 1] = { ...part, text: last.text + part.text };
      else grouped.push(part);
    }
    return grouped;
  }, [line, annotations]);
  if (!kinetic && !annotations.length && active < 0) return line.text;
  return segments.map((segment, i) => {
    const x = (2 * i) / Math.max(1, segments.length - 1) - 1;
    const vars =
      kinetic && segment.text.trim()
        ? ({
            "--arc": x * x,
            "--tilt": x,
            "--wave": Math.sin(i * 1.2),
            "--step": i % 4,
          } as CSSProperties)
        : undefined;
    const selected = active >= 0 && segment.tokenIndex === active;
    if (!vars && !segment.emoji && !selected)
      return <span key={segment.key}>{segment.text}</span>;
    return (
      <span
        key={segment.key}
        style={vars}
        data-token={segment.tokenIndex}
        data-copy={vars ? segment.text : undefined}
        className={`${vars ? "piece " : ""}${segment.emoji ? "lyric-emoji-anchor" : ""}${selected ? " word-current" : ""}`}
      >
        {segment.text}
        {segment.emoji && (
          <span
            className="lyric-emoji"
            aria-hidden="true"
            data-annotation={segment.emoji.id}
            title={segment.emoji.label}
          >
            {segment.emoji.value}
          </span>
        )}
      </span>
    );
  });
}

function Stage({
  design,
  document: lyrics,
  appearance,
  palette,
  reduced,
  annotations,
  previous,
  current,
  next,
  sample,
  timingAvailable,
  activeWord,
  compact,
  viewport,
}: RendererProps & { design: string }) {
  const root = useRef<HTMLDivElement>(null);
  const layout = useMemo(
    () => stageLayout(viewport, current?.text ?? "", appearance.size, compact),
    [viewport, current, appearance.size, compact],
  );
  const options = useStageOptions();
  const { speed, amount } = appearance;
  const particle = design === "record" || design === "magnetic-rose";
  const network = ["web", "branches", "native-design-map"].includes(design);
  const accent =
    appearance.colorMode === "custom" ? options.active : palette?.accent;
  const field = useRef<
    | {
        draw: (
          t: number,
          p: number,
          focus: number,
          wordProgress?: number | null,
        ) => void;
        dispose: () => void;
      }
    | undefined
  >(undefined);
  useLayoutEffect(() => {
    const c = root.current?.querySelector("canvas");
    if (!c || !current || !viewport.width || !viewport.height) return;
    const width = Math.max(1, Math.round(Math.min(1800, viewport.width * 0.9))),
      height = Math.max(1, Math.round(Math.min(980, viewport.height * 0.74)));
    if (c.width !== width) c.width = width;
    if (c.height !== height) c.height = height;
    field.current = particle
      ? particles(c, current.text, amount, design === "magnetic-rose")
      : routes(c, design, amount);
    return () => {
      field.current?.dispose();
      field.current = undefined;
    };
  }, [
    current,
    design,
    amount,
    viewport,
    appearance.font,
    appearance.weight,
    appearance.size,
    appearance.lineSpacing,
    appearance.letterSpacing,
    appearance.alignment,
    annotations,
    particle,
    accent,
  ]);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element || !current || current.startMs === null) return;
    const start = current.startMs;
    let last = -Infinity;
    const pieces = Array.from(element.querySelectorAll<HTMLElement>(".piece"));
    const limit =
      options.rate === "20 FPS"
        ? 48
        : options.rate === "30 FPS"
          ? 31
          : particle || network
            ? amount < 40
              ? 48
              : 31
            : 15;
    const focus = pieces.findIndex((p) => p.classList.contains("word-current"));
    const starts = pieces.map(
      (p) => current.tokens[Number(p.dataset.token)]?.startMs,
    );
    const lengths =
      design === "wall" || design.startsWith("codestyle")
        ? pieces.map((piece) =>
            Math.max(1, graphemes(piece.dataset.copy ?? "").length),
          )
        : [];
    // Paused effects are scrubbed by the shared playback position, including on seek.
    const reels =
      design === "slot-machine" && !reduced
        ? pieces.map((piece) => {
            const effect = piece.animate(
              [
                {
                  transform: "perspective(4em) translateY(-80%) rotateX(68deg)",
                  opacity: 0.36,
                },
                {
                  transform: "perspective(4em) translateY(12%) rotateX(-14deg)",
                  opacity: 1,
                  offset: 0.68,
                },
                {
                  transform: "perspective(4em) translateY(-3%) rotateX(4deg)",
                  offset: 0.88,
                },
                { transform: "none", opacity: 1 },
              ],
              { duration: 1000, fill: "both" },
            );
            effect.pause();
            return effect;
          })
        : [];
    const drifting = [
      "visual",
      "fisheye-visual",
      "butter",
      "codestyle-visual",
    ].includes(design);
    function paint(now: number) {
      if (!element || document.hidden) return false;
      if (now - last < limit && now >= last) return true;
      const frame = sample(now);
      const phase = reduced
        ? 0.5
        : (frame.lineProgress ??
          Math.min(0.95, Math.max(0, (frame.position - start) / 4000)));
      const running =
        !reduced && frame.playback === "playing" && frame.rate > 0;

      last = now;
      const time = reduced ? 0 : frame.position * 0.001;

      if (!particle) element.style.setProperty("--phase", String(phase));
      if (!particle)
        element.style.setProperty(
          "--pulse",
          String(
            reduced ? 0 : Math.sin(Math.PI * (frame.wordProgress ?? phase)),
          ),
        );
      if (drifting)
        element.style.setProperty("--drift", String(Math.sin(time * 1.6)));
      field.current?.draw(
        time,
        phase,
        focus,
        reduced ? null : frame.wordProgress,
      );
      if (
        particle &&
        frame.position - start > 0 &&
        element.style.getPropertyValue("--travel") === "0" &&
        frame.position - start > 1000 &&
        (frame.wordProgress ?? 1) > 0.28
      ) {
        element.style.setProperty("--cue-word-opacity", "1");
        return running;
      }
      if (!particle)
        pieces.forEach((piece, i) => {
          const span = frame.wordProgress ?? (phase * pieces.length) % 1;
          const order = focus < 0 ? phase * pieces.length : focus + span;
          const reveal =
            reduced || (frame.lineProgress === null && focus < 0)
              ? 1
              : Math.min(1, Math.max(0, order - i));

          piece.style.setProperty("--reveal", String(reveal));
          const arrival = wordArrival(
            frame.position,
            start,
            starts[i],
            i,
            pieces.length,
            speed,
            reduced,
          );
          const entry = arrival.toFixed(3);
          if (piece.style.getPropertyValue("--arrival") !== entry)
            piece.style.setProperty("--arrival", entry);
          if (design === "wall" || design.startsWith("codestyle"))
            piece.style.setProperty(
              "--typed",
              String(Math.ceil(reveal * lengths[i]) / lengths[i]),
            );
          if (reels[i]) {
            const stagger = Math.min(220, i * 54);
            const entrance = ((frame.position - start - stagger) * speed) / 38;
            const spin =
              focus === i && frame.wordProgress != null
                ? Math.min(1, frame.wordProgress * 2)
                : 1;
            reels[i].currentTime = Math.min(
              1000,
              Math.max(0, entrance),
              1000 * (1 - ((1 - spin) * amount) / 110),
            );
          }
          const distance =
            i -
            (focus < 0
              ? phase * (pieces.length - 1)
              : focus + (frame.wordProgress ?? 0) - 0.5);
          piece.style.setProperty(
            "--lens",
            (reduced ? 0 : Math.exp(-distance * distance)).toFixed(3),
          );
          if (
            piece.classList.contains("lyric-emoji-anchor") ||
            ["visual", "fisheye-visual", "butter", "silk"].includes(design)
          )
            piece.style.setProperty(
              "--sway",
              String(reduced ? 0 : Math.sin(time * 2 + i)),
            );
        });
      const progress = transitionProgress(
        frame.position,
        start,
        speed,
        reduced,
        design === "butter" || design === "silk" ? 620 : 350,
      );
      if (design === "native-design") {
        const p = transitionProgress(
          frame.position,
          start,
          speed,
          reduced,
          400,
        );
        element.style.setProperty(
          "--pop",
          String((1 - p) ** 2 * Math.cos(p * 4.6)),
        );
      }
      element.style.setProperty("--travel", String((1 - progress) ** 2));
      const motion = lineMotion(progress);
      const entrance = previous ? motion.enter : trackMotion(progress);
      const emphasis =
        frame.wordProgress === null || reduced
          ? 1
          : wordEmphasis(Math.min(1, frame.wordProgress * 4));
      element.style.setProperty(
        "--cue-enter-shift",
        `${entrance.y.toFixed(3)}em`,
      );
      element.style.setProperty(
        "--cue-exit-shift",
        `${motion.exit.y.toFixed(3)}em`,
      );
      element.style.setProperty(
        "--cue-enter-opacity",
        entrance.opacity.toFixed(3),
      );
      element.style.setProperty(
        "--cue-exit-opacity",
        motion.exit.opacity.toFixed(3),
      );
      element.style.setProperty("--cue-word-opacity", emphasis.toFixed(3));
      return running;
    }
    let stop: (() => void) | undefined;
    let visible = true;
    const observer = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      resume();
    });
    observer.observe(element);
    function resume() {
      stop?.();
      last = -Infinity;
      if (visible && !document.hidden)
        stop = runAnimation(paint, {
          now: () => performance.now(),
          request: (callback) => window.requestAnimationFrame(callback),
          cancel: (id) => window.cancelAnimationFrame(id),
        });
    }
    resume();
    document.addEventListener("visibilitychange", resume);
    return () => {
      stop?.();
      reels.forEach((effect) => effect.cancel());
      observer.disconnect();
      document.removeEventListener("visibilitychange", resume);
    };
  }, [
    design,
    current,
    previous,
    sample,
    reduced,
    speed,
    activeWord,
    particle,
    network,
    amount,
    viewport,
    appearance,
    annotations,
    options.rate,
    accent,
  ]);

  function text(line: Line, active = -1) {
    return (
      <Text
        line={line}
        annotations={annotations.get(line.id) ?? empty}
        active={active}
        kinetic={
          lyrics.timing !== "none" && line === current && design !== "reference"
        }
      />
    );
  }

  if (lyrics.timing === "none") {
    return (
      <div className="plain-lyrics">
        <span>Plain lyrics · untimed</span>
        <div>
          {lyrics.lines.map((line) => (
            <p key={line.id} dir="auto">
              {line.text ? text(line) : "\u00a0"}
            </p>
          ))}
        </div>
      </div>
    );
  }

  if (!current)
    return timingAvailable ? null : (
      <p className="lyric-gap">Waiting for playback timing</p>
    );
  const chat = design === "native-design";
  const row = chat ? lyrics.lines.indexOf(current) : 0;
  const history =
    chat && !compact ? lyrics.lines.slice(Math.max(0, row - 2), row) : [];

  return (
    <div
      ref={root}
      data-design={design}
      data-long={(current?.text.length ?? 0) > 55}
      style={
        {
          "--offset":
            (compact ? 0 : (options.vertical * (viewport.height || 0)) / 100) +
            "px",
          "--power": reduced ? 0 : amount / 100,
          "--fit": layout.font + "px",
          "--stage": layout.height + "px",
        } as CSSProperties
      }
      className="live-lyric-lines production"
      aria-label="Synced lyrics"
      data-density={density(compact, viewport)}
    >
      {particle || network ? (
        <canvas aria-hidden="true" className="lyric-field" />
      ) : (
        <Decor
          design={design}
          amount={appearance.amount}
          cue={reduced ? 0 : (current?.id ?? 0)}
        />
      )}
      {chat ? (
        history.map((line, i) =>
          line.gap ? null : (
            <p
              key={line.id}
              className="lyric-neighbor"
              data-right={Math.floor((row - history.length + i) / 2) % 2 === 1}
              dir="auto"
            >
              {text(line)}
            </p>
          ),
        )
      ) : (
        <p data-row="//" className="lyric-neighbor lyric-previous" dir="auto">
          {previous && !previous.gap && text(previous)}
        </p>
      )}
      <p
        data-row={String(current.id).padStart(2, "0") + " \u203a"}
        data-right={chat ? Math.floor(row / 2) % 2 === 1 : undefined}
        className="lyric-current"
        dir="auto"
        key={current.id}
      >
        {text(current, activeWord)}
      </p>
      {!chat && (
        <p data-row="+" className="lyric-neighbor lyric-next" dir="auto">
          {next && !next.gap && text(next)}
        </p>
      )}
    </div>
  );
}

export const referenceRenderer: Renderer = {
  definition: referenceStyle,
  render: (props) => <Stage {...props} design="reference" />,
};

export const renderers = new Map<string, Renderer>(
  productionStyles
    .filter((d) => d.status === "available")
    .map((definition) => [
      definition.displayName,
      {
        definition,
        render: (props) =>
          props.current &&
          props.document.timing !== "none" &&
          (definition.id === "ship" || definition.id === "constellation") ? (
            <WordStage {...props} sky={definition.id === "constellation"} />
          ) : (
            <Stage {...props} design={definition.id} />
          ),
      },
    ]),
);
