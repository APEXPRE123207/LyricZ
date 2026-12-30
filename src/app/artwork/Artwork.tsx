import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isDesktop } from "../../platform/desktop";
import { validFrame, type AudioFrame } from "../audio";
import { features, motion, sourceId, raster } from "./model";
import { gpu, type View, type ImageSource } from "./gpu";
import { loadCover } from "./source";

function mount(host: HTMLDivElement, view: View) {
  const canvas = document.createElement("canvas"),
    poster = document.createElement("canvas");
  host.append(canvas, poster);
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let engine: ReturnType<typeof gpu> | undefined,
    img: ImageSource | undefined,
    id: number | null | undefined;
  let visible = false,
    minimized = false,
    closed = false,
    request = 0,
    timer = 0,
    epoch = 0,
    subscribed = false;
  let last = 0,
    due = 0,
    time = 0,
    since = 0,
    beatId = 0,
    pulse = 0,
    age = 2,
    quiet = true;
  const mouse = [5, 5],
    bands = [0, 0, 0, 0];
  let target = [0, 0, 0, 0, 0, 0];
  function state() {
    return motion(
      view.value,
      visible && !document.hidden && !minimized && !closed && !!engine,
      view.reduced || media.matches,
      quiet,
    );
  }
  async function read(token: number) {
    try {
      const frame = await invoke<AudioFrame>("audio_read", { subscribe: true });
      if (token !== epoch) return;
      if (!validFrame(frame)) throw Error("Invalid analysis");
      target = features(view.value, frame);
      quiet = frame.silent || frame.status !== "active";
      if (frame.beatId !== beatId) {
        beatId = frame.beatId;
        age = 0;
        pulse = target[4];
      }
    } catch {
      if (token !== epoch) return;
      target.fill(0);
      quiet = true;
    }
    timer = window.setTimeout(() => void read(token), quiet ? 125 : 32);
  }
  function draw(now: number) {
    const { animate, fps } = state();
    if (animate) request = requestAnimationFrame(draw);
    if (!img || now < due - 2) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    due = due && now - due < 1000 / fps ? due + 1000 / fps : now + 1000 / fps;
    time += ((dt * view.value.speed) / 100) * (1 + target[5] * 0.45);
    age += dt;
    pulse *= Math.exp(-dt * 2.6);
    bands.forEach(
      (x, i) => (bands[i] += (target[i] - x) * (1 - Math.exp(-dt * 10))),
    );
    if (engine)
      engine.draw(
        view,
        img,
        time,
        bands,
        pulse,
        age,
        animate ? Math.min(1, (now - since) / 650) : 1,
        mouse,
        animate,
      );
    else
      poster
        .getContext("2d")
        ?.drawImage(img, 0, 0, poster.width, poster.height);
  }
  function refresh() {
    cancelAnimationFrame(request);
    due = 0;
    const needed = state().sync && view.audio && isDesktop();
    if (needed !== subscribed) {
      subscribed = needed;
      epoch++;
      clearTimeout(timer);
      if (needed) void read(epoch);
      else {
        void invoke("audio_read", { subscribe: false }).catch(() => {});
        bands.fill(0);
        target.fill(0);
        quiet = true;
        pulse = 0;
      }
    }
    if (closed || !visible || document.hidden || minimized) return;
    const size = Math.max(
      1,
      Math.min(
        { Low: 640, Balanced: 1080, High: 1920 }[view.value.quality],
        Math.round(
          Math.max(host.clientWidth, host.clientHeight) * devicePixelRatio,
        ),
      ),
    );
    const active = engine ? canvas : poster;
    const [w, h] = raster(img?.width ?? 1, img?.height ?? 1, size);
    if (active.width !== w) active.width = w;
    if (active.height !== h) active.height = h;
    request = requestAnimationFrame(draw);
  }
  function restore(e?: Event) {
    e?.preventDefault();
    engine = undefined;
    if (e?.type !== "webglcontextlost") {
      try {
        engine = gpu(canvas);
      } catch (err) {
        console.warn("Static cover fallback", err);
      }
    }
    canvas.hidden = !engine;
    poster.hidden = !!engine;
    refresh();
  }
  canvas.addEventListener("webglcontextlost", restore);
  canvas.addEventListener("webglcontextrestored", restore);
  restore();
  const resize = new ResizeObserver(refresh);
  resize.observe(host);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  });
  observer.observe(host);
  const subscription =
    view.preview && isDesktop()
      ? listen<boolean>("studio-minimized", (e) => {
          minimized = e.payload;
          refresh();
        })
      : null;
  document.addEventListener("visibilitychange", refresh);
  media.addEventListener("change", refresh);
  function move(e: PointerEvent) {
    const b = host.getBoundingClientRect();
    mouse[0] =
      e.type === "pointerleave" ? 5 : ((e.clientX - b.left) * 2) / b.width - 1;
    mouse[1] = 1 - ((e.clientY - b.top) * 2) / b.height;
  }
  host.addEventListener("pointermove", move);
  host.addEventListener("pointerleave", move);
  return {
    update(next: View) {
      view = next;
      const key = sourceId(view.id, view.value.offline);
      if (view.pending && key === null && !view.value.offline && img) {
        id = undefined;
        refresh();
        return;
      }
      if (id !== key) {
        id = key;
        void loadCover(key).then((image) => {
          if (!closed && key === id) {
            since = img ? performance.now() : 0;
            img = image;
            refresh();
          }
        });
      }
      refresh();
    },
    dispose() {
      closed = true;
      refresh();
      resize.disconnect();
      observer.disconnect();
      void subscription?.then((off) => off());
      document.removeEventListener("visibilitychange", refresh);
      media.removeEventListener("change", refresh);
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", move);
      canvas.removeEventListener("webglcontextlost", restore);
      canvas.removeEventListener("webglcontextrestored", restore);
      engine?.dispose();
      if (engine)
        canvas
          .getContext("webgl2")
          ?.getExtension("WEBGL_lose_context")
          ?.loseContext();
      host.replaceChildren();
    },
  };
}
export function Artwork(props: View) {
  const host = useRef<HTMLDivElement>(null),
    instance = useRef<ReturnType<typeof mount> | null>(null);
  const initial = useRef(props);
  useEffect(() => {
    const renderer = mount(host.current!, initial.current);
    instance.current = renderer;
    return () => renderer.dispose();
  }, []);
  const {
    value,
    other,
    divider,
    horizontal,
    audio,
    reduced,
    id,
    pending,
    preview,
  } = props;
  useEffect(
    () =>
      instance.current?.update({
        value,
        other,
        divider,
        horizontal,
        audio,
        reduced,
        id,
        pending,
        preview,
      }),
    [value, other, divider, horizontal, audio, reduced, id, pending, preview],
  );
  return <div className="art-engine" ref={host} />;
}
