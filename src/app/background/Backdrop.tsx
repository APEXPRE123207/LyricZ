import {
  useCallback,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { MediaSnapshot } from "../../platform/media";
import type { Settings } from "../settings";
import type { Background } from "../visualSettings";
import { Artwork } from "../artwork/Artwork";
import { pendingCover } from "../artwork/model";
import { loadCover } from "../artwork/source";
import {
  readingShade,
  asset,
  duration,
  fallback,
  resolve,
  type Choice,
} from "./model";
import { animate, grain } from "./motion";
import "./background.css";

type Props = {
  foregroundCover?: boolean;
  settings: Settings;
  appearance: Background;
  snapshot?: MediaSnapshot;
  reduced: boolean;
};
type Item = Props & { id: string; choice: Choice; colors: string[] };
let texture: string | undefined;
function Layer({
  item,
  active,
  ready,
  fail,
}: {
  item: Item;
  active: boolean;
  ready: () => void;
  fail: (s: string) => void;
}) {
  const {
    choice: c,
    settings,
    snapshot,
    appearance: b,
    reduced,
    colors,
  } = item;
  const v = settings.scene,
    a = settings.artwork,
    el = useRef<HTMLDivElement>(null);
  const audio = settings.audio.enabled && settings.audio.mode === "system",
    paused =
      snapshot?.playback === "paused" || snapshot?.playback === "stopped";
  const field = c.field;
  const key = asset(c),
    video = c.source === "Local video" || c.source === "Track video",
    gradient = c.source === "Album gradient",
    original = c.source === "Album artwork",
    art = original || c.source === "Animated artwork";
  const pixels = { Low: 192, Balanced: 384, High: 640 }[v.quality];
  const cover = !art || a.offline ? null : (snapshot?.artworkId ?? null);
  const stops = gradient ? colors.join(",") : "";
  useEffect(() => {
    if (art || key !== undefined) return;
    const node = el.current!;
    if (gradient && v.noise) {
      if (!texture) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 160;
        texture = grain(canvas);
      }
      node.style.setProperty("--grain", "url(" + texture + ")");
    }
  }, [gradient, v.noise, art, key]);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const host = el.current!;
    const media = host.querySelector("img,video") as
      HTMLImageElement | HTMLVideoElement | null;
    if (media && key) {
      const loaded = () => {
        if (
          (media instanceof HTMLVideoElement &&
            Math.max(media.videoWidth, media.videoHeight) >
              Math.ceil((v.maxVideo * 16) / 9)) ||
          (media instanceof HTMLVideoElement &&
            Math.min(media.videoWidth, media.videoHeight) > v.maxVideo)
        ) {
          fail("Video exceeds the selected resolution limit");
          return;
        }
        ready();
      };
      const bad = () =>
        fail(
          video
            ? "Video missing or codec unsupported"
            : "Image missing or unreadable",
        );
      media.addEventListener("error", bad);
      media.addEventListener(video ? "loadeddata" : "load", loaded);
      media.src = "http://lyriczmedia.localhost/" + key;
      const timeout = setTimeout(() => {
        if (
          !media.clientWidth ||
          (media instanceof HTMLVideoElement
            ? media.readyState < 2
            : !media.naturalWidth)
        )
          bad();
      }, 12000);
      return () => {
        clearTimeout(timeout);
        media.removeEventListener("error", bad);
        media.removeEventListener(video ? "loadeddata" : "load", loaded);
      };
    }
    if (art) {
      void loadCover(cover).then(() => {
        if (!cancelled) ready();
      });
    } else if (key === "")
      queueMicrotask(() => {
        if (!cancelled) fail("No assigned local file");
      });
    else
      queueMicrotask(() => {
        if (!cancelled) ready();
      });
    return () => {
      cancelled = true;
    };
  }, [key, active, ready, fail, video, v.maxVideo, art, cover]);
  useEffect(() => {
    const media = el.current?.querySelector("video,img");
    return () => {
      if (media instanceof HTMLVideoElement) media.pause();
      media?.removeAttribute("src");
      if (media instanceof HTMLVideoElement) media.load();
    };
  }, []);
  useEffect(() => {
    if (!gradient && key === undefined) return;
    return animate(
      el.current!,
      v,
      field,
      stops.split(","),
      audio,
      reduced,
      paused,
      active,
      fail,
    );
  }, [v, field, stops, audio, reduced, paused, active, fail, gradient, key]);
  const pos = v.x + "% " + v.y + "%";
  const style: CSSProperties = {
    objectFit: v.stretch ? "fill" : b.fit === "fit" ? "contain" : "cover",
    objectPosition: pos,
    transformOrigin: pos,
  };
  return (
    <div
      className={"bg-layer art-" + b.fit}
      ref={el}
      data-source={c.source}
      style={{ background: c.source === "Solid colour" ? c.color : undefined }}
    >
      {gradient && (
        <>
          <canvas
            className="field-canvas"
            width={pixels}
            height={Math.round(pixels * 0.5625)}
          />
          {v.noise && <div className="bg-grain" />}
        </>
      )}
      {video && (
        <video
          muted
          playsInline
          loop
          preload="auto"
          disablePictureInPicture
          disableRemotePlayback
          style={style}
        />
      )}
      {c.source === "Local image" && <img alt="" style={style} />}
      {art && settings.enabled.Artwork && !item.foregroundCover && (
        <div
          className="bg-art"
          style={
            {
              transform: "scale(" + (v.zoom * a.scale) / 10000 + ")",
              transformOrigin: pos,
              opacity: a.opacity / 100,
              "--art-pos": pos,
              "--album-halo": colors[1] ?? "#7760bb",
            } as CSSProperties
          }
        >
          <Artwork
            id={cover}
            pending={pendingCover(snapshot?.artworkStatus)}
            audio={active && audio}
            reduced={reduced || !active}
            value={
              original
                ? {
                    ...a,
                    style: "Original",
                    mode: "Static",
                    brightness: 100,
                    contrast: 100,
                    saturation: 100,
                    glow: 0,
                  }
                : a
            }
          />
        </div>
      )}
    </div>
  );
}

export function Backdrop(props: Props) {
  const { settings, snapshot, appearance: b } = props,
    v = settings.scene;
  const [system, setSystem] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const changed = () => setSystem(m.matches);
    m.addEventListener("change", changed);
    return () => m.removeEventListener("change", changed);
  }, []);
  const reduced = props.reduced || system || v.reduced;
  const [shown, show] = useState<Item>();
  const selected = resolve(v, snapshot?.track);
  const identity = selected.source + ":" + asset(selected) + ":" + v.maxVideo;
  const [failure, setFailure] = useState({ id: "", error: "" });
  const error = failure.id === identity ? failure.error : "";
  const choice = error ? fallback(selected) : selected;
  const art =
    choice.source === "Animated artwork" || choice.source === "Album artwork";
  const pendingTrack =
    !!shown &&
    pendingCover(snapshot?.artworkStatus) &&
    !snapshot?.artworkId &&
    shown.choice.source === choice.source &&
    (art || choice.source === "Album gradient");
  const media = pendingTrack ? shown.snapshot : snapshot;
  const colors =
    choice.custom || !media?.artworkId
      ? [choice.color, choice.second, choice.third]
      : media.palette.stops;
  const id = JSON.stringify([
    choice.source,
    asset(choice),
    choice.source === "Album gradient"
      ? [choice.field, ...colors]
      : choice.source === "Solid colour"
        ? choice.color
        : art
          ? [
              settings.artwork.style,
              settings.artwork.offline ? null : media?.artworkId,
            ]
          : null,
  ]);
  const item = { ...props, snapshot: media, reduced, id, choice, colors };
  const [previous, keep] = useState<Item>();
  const [current, setCurrent] = useState(id);
  if (current !== id) {
    setCurrent(id);
    if (!error && failure.id) setFailure({ id: "", error: "" });
  }
  const ms = duration(v, reduced);
  const latest = useRef({ shown, item, ms });
  useLayoutEffect(() => {
    latest.current = { shown, item, ms };
  });
  const onReady = useCallback(() => {
    const state = latest.current;
    if (state.item.id !== id || state.shown?.id === id) return;
    keep(state.ms ? state.shown : undefined);
    show(state.item);
  }, [id]);
  const fail = useCallback(
    (message: string) => setFailure({ id: identity, error: message }),
    [identity],
  );
  useEffect(() => {
    if (previous) {
      const timer = setTimeout(() => keep(undefined), ms + 40);
      return () => clearTimeout(timer);
    }
  }, [previous, ms]);
  const pending = shown?.id !== id;
  const back = pending ? shown : previous;
  const through = v.transition === "Through black";
  const filter =
    "blur(" +
    b.blur +
    "px) saturate(" +
    b.saturation +
    "%) contrast(" +
    v.contrast +
    "%) brightness(" +
    v.brightness +
    "%)";
  return (
    <>
      <div
        className="visual-backdrop"
        data-state={
          error
            ? asset(selected) === ""
              ? "unavailable"
              : "error"
            : pending
              ? "loading"
              : "ready"
        }
        style={{
          filter: art
            ? `saturate(${b.saturation}%) contrast(${v.contrast}%) brightness(${v.brightness}%)`
            : filter,
          opacity: art ? 1 : b.opacity / 100,
        }}
      >
        {[...(back && back.id !== id ? [back] : []), item].map((layer) => {
          const active = layer.id === id;
          return (
            <div
              key={layer.id}
              className="bg-buffer"
              style={{
                // Never hide the first cover behind a second animation frame.
                // Keep a previous scene visible while its replacement decodes.
                opacity: active && pending && (back || !art) ? 0 : 1,
                animation:
                  !pending && previous && ms
                    ? (active
                        ? through
                          ? "scene-black"
                          : v.transition === "Dissolve"
                            ? "scene-soft"
                            : "scene-in"
                        : "scene-out") +
                      " " +
                      ms +
                      "ms ease both"
                    : undefined,
              }}
            >
              <Layer item={layer} active={active} ready={onReady} fail={fail} />
            </div>
          );
        })}
      </div>
      <div
        className="visual-dimmer"
        style={
          {
            backgroundColor: art
              ? "transparent"
              : "rgb(0 0 0 / " + b.dim / 100 + ")",
            "--reading-shade": readingShade(
              choice.source === "Solid colour" ? [choice.color] : colors,
              b.dim,
              v.brightness,
              art || !!asset(choice),
            ),
          } as React.CSSProperties
        }
      />
      {error && (
        <small role="status" className="bg-error">
          {error} · using artwork
        </small>
      )}
    </>
  );
}
