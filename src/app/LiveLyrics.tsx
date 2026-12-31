import { Demo } from "./Demo";
import { useStageOptions } from "./lyrics-renderer/options";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type {
  Annotation,
  LyricsDocument,
  LyricsState,
} from "../platform/lyrics";
import { defaultAppearance, lyricFont } from "./lyricAppearance";
import { lyricsIndex } from "./lyricTiming";
import type { LiveLyrics } from "./useLyrics";
import type { LiveMedia } from "./useMedia";
import { renderers, referenceRenderer } from "./lyrics-renderer/Reference";
import { groupAnnotations } from "./lyrics-renderer/segments";
import { emptyCue, sameCue, sampleFrame } from "./lyrics-renderer/timeline";

const spatialStyles = new Set([
  "Ship",
  "Wall",
  "Codestyle",
  "Codestyle Visual",
  "Branches",
  "Web",
  "Native Design Map",
]);

export const statuses: Record<string, string> = {
  noTrack: "Play a track to show lyrics",
  offline:
    "Enable LRCLIB in Lyrics Studio → Lyrics sources, or import an LRC or TXT file.",
  loading: "Looking up lyrics…",
  searching: "Searching LRCLIB…",
  missing: "No lyrics available for this recording",
  review: "Review the matching recordings in Lyrics Studio",
  ready: "Lyrics available",
  instrumental: "Instrumental track",
  needsMetadata:
    "Artist information is missing. Search or import lyrics in Lyrics Studio.",
  error: "Lyrics lookup unavailable",
};

function Scene({
  document,
  state,
  media,
  compact,
  annotations,
}: {
  document: LyricsDocument;
  state: LyricsState;
  media?: LiveMedia;
  compact: boolean;
  annotations: readonly Annotation[];
}) {
  const index = useMemo(() => lyricsIndex(document), [document]);
  const grouped = useMemo(() => groupAnnotations(annotations), [annotations]);
  const [cue, setCue] = useState(emptyCue);
  const {
    fileOffsetMs: file,
    globalOffsetMs: global,
    trackOffsetMs: track,
  } = state;
  const anchor = useMemo(
    () =>
      media
        ? {
            clock: media.snapshot.clock,
            playback: media.snapshot.playback,
            receivedAt: media.receivedAt,
          }
        : undefined,
    [media],
  );
  const sample = useCallback(
    (now: number) => sampleFrame(index, anchor, { file, global, track }, now),
    [index, anchor, file, global, track],
  );
  const host = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [systemReduced, setSystemReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const appearance = state.appearance ?? defaultAppearance;

  useEffect(() => {
    if (document.timing === "none") return;
    let timer: number | undefined;
    function tick() {
      const frame = sample(performance.now());
      setCue((previous) =>
        sameCue(previous, frame.cue) ? previous : frame.cue,
      );
      if (!window.document.hidden && Number.isFinite(frame.untilBoundary)) {
        timer = window.setTimeout(tick, Math.max(16, frame.untilBoundary + 2));
      }
    }
    function visibility() {
      window.clearTimeout(timer);
      if (!window.document.hidden) tick();
    }
    visibility();
    window.document.addEventListener("visibilitychange", visibility);
    return () => {
      window.clearTimeout(timer);
      window.document.removeEventListener("visibilitychange", visibility);
    };
  }, [document.timing, sample]);

  useEffect(() => {
    const element = host.current?.closest(
      ".presentation.mode-lyrics .live-lyrics[data-spatial=true], .presentation[data-sky=true] .live-lyrics, .presentation[data-cover]:not([data-cover=none]) .live-lyrics, .floating-lyrics, .presentation, .lyrics-preview .sample",
    );
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      setViewport((previous) =>
        width === previous.width && height === previous.height
          ? previous
          : { width, height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [appearance.style]);

  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = (event: MediaQueryListEvent) =>
      setSystemReduced(event.matches);
    preference.addEventListener("change", changed);
    return () => preference.removeEventListener("change", changed);
  }, []);

  const palette = media?.snapshot.palette;
  const options = useStageOptions();
  const color =
    appearance.colorMode === "album" && palette
      ? `color-mix(in srgb, ${palette.accent} 20%, white)`
      : appearance.color;
  const inactive =
    appearance.colorMode === "album" && palette
      ? `color-mix(in srgb, ${palette.secondary} 24%, #dcdce3)`
      : appearance.inactiveColor;
  const style = {
    "--lyric-base":
      appearance.colorMode === "album" && palette
        ? palette.dominant
        : "#131624",
    "--lyric-contrast":
      appearance.colorMode === "album" && palette ? palette.foreground : color,
    "--lyric-font": lyricFont(appearance.font),
    "--lyric-size": `${appearance.size}px`,
    "--lyric-weight": appearance.weight,
    "--lyric-tracking": `${appearance.letterSpacing / 1000}em`,
    "--lyric-leading": appearance.lineSpacing / 100,
    "--lyric-color": color,
    "--lyric-inactive": inactive,
    "--lyric-opacity": appearance.opacity / 100,
    "--lyric-alignment": appearance.alignment,
    "--lyric-accent":
      appearance.colorMode === "album"
        ? (palette?.accent ?? appearance.color)
        : options.active,
  } as CSSProperties;
  const renderer = renderers.get(appearance.style) ?? referenceRenderer;
  const Surface = renderer.render;
  const reduced = systemReduced || appearance.reduced;
  return (
    <div
      className={`live-lyrics${compact ? " live-lyrics-compact" : ""}`}
      style={style}
      ref={host}
      data-spatial={spatialStyles.has(appearance.style)}
      data-motion={reduced ? "reduced" : "normal"}
    >
      <Surface
        key={renderer.definition.id}
        document={document}
        appearance={appearance}
        palette={palette}
        viewport={viewport}
        compact={compact}
        reduced={reduced}
        annotations={grouped}
        timingAvailable={!!anchor?.clock.valid}
        previous={index.lines[cue.previous]}
        current={index.lines[cue.line]}
        next={index.lines[cue.next]}
        activeWord={cue.word}
        sample={sample}
      />
    </div>
  );
}

export function LyricsPreview({
  lyrics,
  media,
  compact = false,
}: {
  lyrics: LiveLyrics;
  media?: LiveMedia;
  compact?: boolean;
}) {
  const state = lyrics.state;
  const options = useStageOptions();
  if (
    options.offline &&
    media?.snapshot.active == null &&
    window.document.documentElement.dataset.surface
  )
    return <Demo appearance={state?.appearance ?? defaultAppearance} />;
  const current =
    state?.generation != null &&
    state.generation === media?.snapshot.generation;
  const document = current ? lyrics.document : undefined;
  if (document && state && document.format !== "instrumental") {
    return (
      <Scene
        key={state.documentId}
        document={document}
        state={state}
        media={media}
        compact={compact}
        annotations={lyrics.annotations}
      />
    );
  }
  return (
    <div className="live-lyrics">
      <p className="lyric-status">
        {current
          ? state.status === "offline" && state.error
            ? state.error
            : (statuses[state.status] ?? "Lyrics unavailable")
          : lyrics.error || "Play a track to show lyrics"}
      </p>
    </div>
  );
}
