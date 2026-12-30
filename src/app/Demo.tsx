import { useStageOptions } from "./lyrics-renderer/options";
import {
  useLayoutEffect,
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
  type CSSProperties,
} from "react";
import { fixture, duration, symbols } from "./lyrics-renderer/fixture";
import { groupAnnotations } from "./lyrics-renderer/segments";
import { lyricsIndex } from "./lyricTiming";
import { sampleFrame } from "./lyrics-renderer/timeline";
import { renderers } from "./lyrics-renderer/Reference";
import { lyricFont, type Appearance } from "./lyricAppearance";
import type { Timing } from "../platform/lyrics";
export function Demo({
  appearance,
  position = 4800,
  paused = false,
  timing = "word",
  accent = "#62e5d4",
}: {
  appearance: Appearance;
  position?: number;
  paused?: boolean;
  timing?: Timing;
  accent?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [viewport, resize] = useState({ width: 0, height: 0 });
  const [visible, see] = useState(true);
  const [system, setSystem] = useState(false);
  const options = useStageOptions();
  const doc = useMemo(() => fixture(timing), [timing]);
  const index = useMemo(() => lyricsIndex(doc), [doc]);
  const [cue, setCue] = useState(
    () =>
      sampleFrame(
        index,
        {
          receivedAt: 0,
          playback: "paused",
          clock: {
            valid: true,
            positionMs: position,
            rate: 1,
            durationMs: duration,
            seekMinMs: 0,
            seekMaxMs: duration,
          },
        },
        { file: 0, global: 0, track: 0 },
        0,
      ).cue,
  );
  const annotations = useMemo(
    () => groupAnnotations(symbols(doc, appearance.frequency)),
    [doc, appearance.frequency],
  );
  const epoch = useRef(0);
  const sample = useCallback(
    (now: number) =>
      sampleFrame(
        index,
        {
          receivedAt: now,
          playback: paused ? "paused" : "playing",
          clock: {
            valid: true,
            positionMs:
              (position + (paused ? 0 : Math.max(0, now - epoch.current))) %
              duration,
            rate: 1,
            durationMs: duration,
            seekMinMs: 0,
            seekMaxMs: duration,
          },
        },
        { file: 0, global: 0, track: 0 },
        now,
      ),
    [index, position, paused],
  );
  useEffect(() => {
    const h = host.current!;
    const ro = new ResizeObserver(([e]) =>
      resize({ width: e.contentRect.width, height: e.contentRect.height }),
    );
    const io = new IntersectionObserver(([e]) => see(e.isIntersecting));
    ro.observe(h);
    io.observe(h);
    const pref = matchMedia("(prefers-reduced-motion: reduce)");
    function update() {
      setSystem(pref.matches);
    }
    update();
    pref.addEventListener("change", update);
    return () => {
      ro.disconnect();
      io.disconnect();
      pref.removeEventListener("change", update);
    };
  }, []);
  useLayoutEffect(() => {
    epoch.current = performance.now();
  }, [position, paused]);
  useLayoutEffect(() => {
    if (!visible) return;
    let id: number;
    function tick() {
      clearTimeout(id);
      if (document.hidden) return;
      const f = sample(performance.now());
      setCue(f.cue);
      if (Number.isFinite(f.untilBoundary))
        id = window.setTimeout(tick, Math.max(16, f.untilBoundary + 2));
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [sample, visible]);
  const View = renderers.get(appearance.style)!.render;
  const reduced = appearance.reduced || system;
  return (
    <div
      className="demo live-lyrics"
      ref={host}
      data-motion={reduced ? "reduced" : "normal"}
      style={
        {
          "--lyric-accent":
            appearance.colorMode === "album" ? accent : options.active,
          "--lyric-color": appearance.color,
          "--lyric-weight": appearance.weight,
          "--lyric-inactive": appearance.inactiveColor,
          "--lyric-leading": appearance.lineSpacing / 100,
          "--lyric-tracking": appearance.letterSpacing / 1000 + "em",
          "--lyric-font": lyricFont(appearance.font),
          "--lyric-alignment": appearance.alignment,
          "--lyric-opacity": appearance.opacity / 100,
        } as CSSProperties
      }
    >
      <View
        document={doc}
        appearance={appearance}
        annotations={annotations}
        viewport={viewport}
        compact={viewport.height < 160}
        timingAvailable
        reduced={reduced}
        previous={index.lines[cue.previous]}
        current={index.lines[cue.line]}
        next={index.lines[cue.next]}
        activeWord={cue.word}
        sample={sample}
      />
    </div>
  );
}
