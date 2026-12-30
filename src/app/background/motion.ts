import { invoke } from "@tauri-apps/api/core";
import { validFrame, type AudioFrame } from "../audio";
import { shouldPlay, type Scene, type Choice } from "./model";

export function animate(
  host: HTMLElement,
  v: Scene,
  fieldType: Choice["field"],
  colors: string[],
  audio: boolean,
  reduced: boolean,
  paused: boolean,
  active: boolean,
  error: (s: string) => void,
) {
  const canvas = host.querySelector("canvas.field-canvas"),
    video = host.querySelector("video");
  const ctx =
    canvas instanceof HTMLCanvasElement ? canvas.getContext("2d") : null;
  const media = host.querySelector<HTMLElement>("video,img");
  let raf = 0,
    timer = 0,
    epoch = 0,
    subscribed = false,
    closed = false,
    target = 0,
    energy = 0,
    t = 0,
    then = 0,
    due = 0,
    play = false;
  if (video) {
    video.muted = video.defaultMuted = true;
    video.playbackRate = v.videoRate / 100;
  }
  function field(g: CanvasRenderingContext2D) {
    const w = g.canvas.width,
      h = g.canvas.height;
    const x = 0.5 + 0.26 * Math.sin(t * 0.72),
      y = 0.5 + 0.31 * Math.cos(t * 0.48);
    const dx = Math.cos(0.7 + t * 0.25) * w * 0.6,
      dy = Math.sin(0.7 + t * 0.25) * h * 0.6;
    const base =
      fieldType === "Linear"
        ? g.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy)
        : g.createRadialGradient(
            w * x,
            h * y,
            0,
            w * x,
            h * y,
            w * (0.67 + energy * 0.12),
          );
    colors.forEach((color, i) => base.addColorStop(i / 2, color));
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    if (fieldType === "Mesh") {
      for (let i = 0; i < 4; i++) {
        const x = ((i % 2) + 0.11 * Math.sin(t + i)) * w,
          y = (Math.floor(i / 2) + 0.14 * Math.cos(t + i)) * h;
        const corner = g.createRadialGradient(x, y, 0, x, y, w * 0.76);
        corner.addColorStop(0, colors[i % 3]);
        corner.addColorStop(1, colors[i % 3] + "00");
        g.fillStyle = corner;
        g.fillRect(0, 0, w, h);
      }
    } else if (fieldType === "Flow") {
      for (let i = 0; i < 5; i++) {
        const a = t * (0.3 + i * 0.07) + i * 2.51;
        const u = w * (0.5 + 0.48 * Math.cos(a + energy * 0.2)),
          p = h * (0.5 + 0.5 * Math.sin(a * 1.4));
        const cloud = g.createRadialGradient(
          u,
          p,
          0,
          u,
          p,
          w * (0.4 + 0.06 * Math.sin(a * 3)),
        );
        const color = colors[(i + 1) % 3];
        cloud.addColorStop(0, color);
        cloud.addColorStop(1, color + "00");
        g.fillStyle = cloud;
        g.fillRect(0, 0, w, h);
      }
    }
  }
  function frame(now: number) {
    if (play && (ctx || v.parallax || subscribed))
      raf = requestAnimationFrame(frame);
    if (now < due - 1) return;
    const dt = Math.min(0.1, (now - then) / 1000);
    then = now;
    const period = 1000 / v.fps;
    due = due && now - due < period ? due + period : now + period;
    energy += (target - energy) * (1 - Math.exp(-dt * 7));
    if (play) t += dt * v.speed * 0.005 * (1 + energy);
    if (ctx) field(ctx);
    if (media) {
      const p = play ? v.parallax / 100 : 0;
      media.style.transform =
        "translate(" +
        p * 2 * Math.sin(t) +
        "%," +
        p * 2 * Math.cos(t * 0.83) +
        "%) scale(" +
        (v.zoom / 100) * (1 + p * 0.05 + energy * 0.045) +
        ")";
      media.style.filter = "brightness(" + (1 + energy * 0.15) + ")";
    }
  }
  async function sample(token: number) {
    try {
      const a = await invoke<AudioFrame>("audio_read", { subscribe: true });
      if (epoch !== token) return;
      target =
        validFrame(a) && !a.silent && a.status === "active"
          ? Math.min(
              1,
              (Math.sqrt(a.loudness) +
                Math.sqrt(Math.sqrt(a.bands[0])) +
                a.strength * 0.3) *
                v.sensitivity *
                0.04,
            )
          : 0;
    } catch {
      target = 0;
    }
    if (epoch === token)
      timer = window.setTimeout(() => void sample(token), 45);
  }
  function sync() {
    cancelAnimationFrame(raf);
    due = 0;
    play =
      active &&
      !closed &&
      shouldPlay(v, !document.hidden, paused && !!video, reduced);
    const needed = play && audio && v.mode === "Music reactive";
    if (subscribed !== needed) {
      subscribed = needed;
      epoch++;
      clearTimeout(timer);
      if (needed) void sample(epoch);
      else {
        target = energy = 0;
        void invoke("audio_read", { subscribe: false }).catch(() => {});
      }
    }
    if (video) {
      video.style.transition =
        reduced || v.reduced
          ? "none"
          : "opacity " + Math.min(700, v.duration) + "ms ease";
      video.style.opacity = paused && v.pause ? "0.78" : "1";
      if (play)
        void video.play().catch((e) => {
          if (!closed && play && e.name !== "AbortError")
            error("Cannot play this codec");
        });
      else video.pause();
    }
    if (!closed && !document.hidden) frame(performance.now());
  }
  sync();
  document.addEventListener("visibilitychange", sync);
  return () => {
    closed = true;
    sync();
    document.removeEventListener("visibilitychange", sync);
  };
}
export function grain(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d");
  if (!g) return;
  const img = g.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = n;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return canvas.toDataURL();
}
