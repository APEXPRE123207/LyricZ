import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useRef } from "react";
import { isDesktop } from "../../platform/desktop";
import { validFrame, type AudioFrame } from "../audio";
import { gpu, type Paint } from "./gpu";
import {
  behavior,
  mix,
  palette,
  response,
  schedule,
  nextDeadline,
  smooth,
  type Lighting,
} from "./model";
type Input = {
  settings: Lighting;
  album?: string[];
  edges: boolean[];
  playback: string;
  reduced: boolean;
  preview?: boolean;
  audio: boolean;
};
function fallback(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  return {
    dispose() {},
    draw({ settings: v, edges, colors, alpha, time, scale, levels }: Paint) {
      if (!ctx) return;
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        if (!edges[i]) continue;
        ctx.save();
        ctx.translate([0, w, w, 0][i], [0, 0, h, h][i]);
        ctx.rotate((i * Math.PI) / 2);
        const length = i % 2 ? h : w;
        const gradient = ctx.createLinearGradient(0, 0, length, 0);
        for (let j = 0; j <= 12; j++) {
          const k = (i * 12 + j) % 48;
          const c = Math.floor(k / 16) * 3;
          const rgb = colors.slice(c, c + 3).map((x) => Math.round(x * 255));
          gradient.addColorStop(
            j / 12,
            "rgba(" +
              rgb.join(",") +
              "," +
              Math.min(
                0.8,
                alpha *
                  (0.5 +
                    0.22 * Math.sin((k * Math.PI) / 8 - time) +
                    levels[0] * 0.25),
              ) +
              ")",
          );
        }
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, length, v.thickness * scale);
        for (let j = 0; j < 10; j++) {
          ctx.globalAlpha = (0.13 * (1 - j / 10) * v.intensity) / 100;
          ctx.fillRect(
            0,
            0,
            length,
            Math.min(Math.min(w, h) * 0.32, ((j + 1) * v.glow * scale) / 10),
          );
        }
        ctx.restore();
      }
    },
  };
}
function mount(host: HTMLDivElement, initial: Input) {
  let input = initial;
  let canvas = document.createElement("canvas");
  host.replaceChildren(canvas);
  let renderer: ReturnType<typeof gpu>;
  try {
    renderer = gpu(canvas);
  } catch {
    renderer = undefined;
  }
  let output: ReturnType<typeof fallback>;
  function switchToCanvas() {
    renderer?.dispose();
    renderer = undefined;
    const { width, height } = canvas;
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    host.replaceChildren(canvas);
    output = fallback(canvas);
    host.dataset.backend = "canvas";
  }
  if (!renderer) switchToCanvas();
  else {
    output = renderer;
    host.dataset.backend = "webgl2";
  }
  let target = palette(input.settings, input.album),
    from = target.slice();
  const colors = target.slice();
  let changed = 0,
    visible = true,
    closed = false,
    request = 0,
    timer = 0,
    audioTimer = 0,
    subscribed = false,
    token = 0;
  let due = 0,
    previous = 0,
    time = 0,
    opacity = 0,
    quiet = true,
    lastBeat = 0,
    ripple = 10,
    pulse = 0;
  const levels = response(input.settings);
  let goal = levels.slice(),
    slow = 0,
    quality = 1;
  let width = 0,
    height = 0;
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  function wake() {
    if (!closed && visible && !request) {
      clearTimeout(timer);
      request = requestAnimationFrame(paint);
    }
  }
  async function sample(id: number) {
    let delay = 40;
    try {
      const wasQuiet = quiet;
      const frame = await invoke<AudioFrame>("audio_read", { subscribe: true });
      if (closed || id !== token) return;
      if (!validFrame(frame)) throw Error();
      goal = response(input.settings, frame);
      quiet = frame.silent || frame.status !== "active";
      if (wasQuiet !== quiet) wake();
      if (frame.beatId > lastBeat && frame.strength > 0.04) {
        ripple = 0;
        pulse = Math.min(1, (frame.strength * input.settings.beat) / 55);
      }
      lastBeat = frame.beatId;
      delay = frame.status !== "active" ? 600 : quiet ? 110 : 33;
    } catch {
      if (closed || id !== token) return;
      quiet = true;
      goal.fill(0);
      delay = 900;
    }
    if (!closed && id === token) {
      if (
        !quiet ||
        levels.some((x) => x > 0.003) ||
        Math.abs(opacity - input.settings.opacity / 100) > 0.002
      )
        wake();
      audioTimer = window.setTimeout(() => void sample(id), delay);
    }
  }
  function reconcile() {
    const needed =
      visible &&
      input.edges.some(Boolean) &&
      !closed &&
      input.audio &&
      isDesktop() &&
      input.settings.motion === "Music Sync";
    if (needed !== subscribed) {
      subscribed = needed;
      token++;
      clearTimeout(audioTimer);
      if (needed) void sample(token);
      else {
        void invoke("audio_read", { subscribe: false }).catch(() => {});
        goal.fill(0);
        quiet = true;
        lastBeat = 0;
      }
    }
    if (!visible || closed) {
      cancelAnimationFrame(request);
      request = 0;
      clearTimeout(timer);
      due = previous = 0;
    } else wake();
  }
  function paint(now: number) {
    request = 0;
    if (closed || !visible || !width || !height) return;
    const v = input.settings;
    const reduced = input.reduced || media.matches || v.reduced;
    const plan = schedule(true, v, quiet, reduced);
    const policy = behavior(v, input.playback, quiet);
    const interval = 1000 / (renderer ? plan.fps : Math.min(plan.fps, 15));
    const elapsed = previous ? now - previous : interval;
    if (now < due - 2 && due - now <= interval) {
      timer = window.setTimeout(wake, Math.max(0, due - now - 15));
      return;
    }
    if (
      v.adaptive &&
      elapsed > interval * 1.65 &&
      elapsed < 300 &&
      plan.animate
    ) {
      if (++slow > 20) {
        quality = Math.max(0.55, quality - 0.15);
        slow = 0;
      }
    } else slow = Math.max(0, slow - 0.25);
    due = nextDeadline(now, due, interval);
    previous = now;
    const dt = Math.min(elapsed, 100);
    const ratio =
      Math.min(devicePixelRatio, 2) *
      (v.quality === "High" ? 1 : v.quality === "Low" ? 0.5 : 0.76) *
      (v.adaptive ? quality : 1);
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const fade = v.transition ? Math.min(1, (now - changed) / v.transition) : 1;
    for (let i = 0; i < 9; i++) colors[i] = mix(from[i], target[i], fade);
    const wanted =
      (v.opacity / 100) * (policy === "Dim" ? 0.32 : policy === "Off" ? 0 : 1);
    opacity = smooth(opacity, wanted, dt, v);
    let moving = Math.abs(opacity - wanted) > 0.002 || fade < 1;
    for (let i = 0; i < levels.length; i++) {
      const end = policy === "Continue" ? goal[i] * (reduced ? 0.25 : 1) : 0;
      levels[i] = smooth(levels[i], end, dt, v);
      moving ||= Math.abs(end - levels[i]) > 0.003;
    }
    const animate =
      input.edges.some(Boolean) &&
      v.opacity > 0 &&
      plan.animate &&
      policy !== "Off" &&
      policy !== "Hold";
    if (animate) {
      time +=
        ((((dt * 0.001 * v.speed) / 100) * v.amount) / 65) *
        (policy === "Dim" ? 0.2 : 1) *
        (1 + levels[0] * 0.5 + levels[5] * 0.22);
      ripple += dt / 1000;
    }
    const scale = ratio * (input.preview ? Math.min(width / 720, 0.85) : 1);
    try {
      output.draw({
        settings: v,
        colors,
        levels,
        time,
        alpha: opacity,
        edges: input.edges.map(Number),
        scale,
        ripple: v.motion === "Ambient" ? time % 1.65 : ripple,
        pulse: reduced || !animate ? 0 : v.motion === "Ambient" ? 0.67 : pulse,
      });
    } catch {
      if (renderer) switchToCanvas();
      else {
        host.replaceChildren();
        visible = false;
        reconcile();
        return;
      }
      moving = true;
    }
    if (animate || moving) {
      if (due - now > 40) timer = window.setTimeout(wake, due - now - 16);
      else wake();
    }
  }
  function lost(e: Event) {
    e.preventDefault();
    switchToCanvas();
    wake();
  }
  const original = canvas;
  original.addEventListener("webglcontextlost", lost);
  const resize = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    wake();
  });
  resize.observe(host);
  let intersecting = true;
  let minimized = false;
  function visibility() {
    visible = intersecting && !document.hidden && !minimized;
    reconcile();
  }
  const subscription =
    initial.preview && isDesktop()
      ? listen<boolean>("studio-minimized", (event) => {
          if (!closed && minimized !== event.payload) {
            minimized = event.payload;
            visibility();
          }
        }).catch(() => undefined)
      : undefined;
  const observer = new IntersectionObserver(([entry]) => {
    intersecting = entry.isIntersecting;
    visibility();
  });
  observer.observe(host);
  document.addEventListener("visibilitychange", visibility);
  media.addEventListener("change", wake);
  visibility();
  return {
    update(next: Input) {
      if (
        input.settings === next.settings &&
        input.audio === next.audio &&
        input.playback === next.playback &&
        input.reduced === next.reduced &&
        input.edges.every((value, i) => value === next.edges[i]) &&
        input.album?.join() === next.album?.join()
      )
        return;
      if (
        next.settings.fps !== input.settings.fps ||
        next.settings.motion !== input.settings.motion
      )
        due = 0;
      input = next;
      const nextColors = palette(next.settings, next.album);
      if (nextColors.some((x, i) => x !== target[i])) {
        from = colors.slice();
        target = nextColors;
        changed = performance.now();
      }
      reconcile();
    },
    dispose() {
      closed = true;
      void subscription?.then((unlisten) => unlisten?.());
      reconcile();
      observer.disconnect();
      resize.disconnect();
      media.removeEventListener("change", wake);
      document.removeEventListener("visibilitychange", visibility);
      original.removeEventListener("webglcontextlost", lost);
      output.dispose();
      host.replaceChildren();
    },
  };
}
export function Light(props: Input) {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof mount> | null>(null);
  useEffect(() => {
    if (!engine.current && host.current)
      engine.current = mount(host.current, props);
    else engine.current?.update(props);
  });
  useEffect(
    () => () => {
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );
  return <div ref={host} className="light-field" aria-hidden="true" />;
}
