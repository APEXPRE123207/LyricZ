import { artworkStyles } from "../catalogue.ts";
import type { AudioFrame } from "../audio";
export type Style = (typeof artworkStyles)[number];
export const modes = ["Static", "Ambient", "Music reactive"] as const;
export const qualities = ["Low", "Balanced", "High"] as const;
export const palettes = ["Artwork", "Monochrome", "Custom"] as const;
export const controls = {
  density: 72,
  size: 85,
  depth: 55,
  parallax: 40,
  distortion: 48,
  spacing: 12,
  quantize: 0,
  rotation: 10,
  rgb: 0,
  breathing: 30,
  pointer: false,
  palette: "Artwork" as (typeof palettes)[number],
  ink: "#91f6ce",
};
export const initial = {
  style: "Original" as Style,
  scale: 100,
  opacity: 100,
  radius: 14,
  mode: "Ambient" as (typeof modes)[number],
  quality: "Balanced" as (typeof qualities)[number],
  speed: 75,
  sensitivity: 60,
  bass: 70,
  beat: 60,
  intensity: 65,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  glow: 0,
  reduced: false,
  fps: 30,
  offline: false,
  styles: {} as Partial<Record<Style, typeof controls>>,
};
export type Art = typeof initial;
export function validateArt(raw: Record<string, unknown>): Art {
  const v = { ...initial, styles: {} as Art["styles"] };
  function bound(value: unknown, fallback: number, min = 0, max = 100) {
    return typeof value === "number" && Number.isFinite(value)
      ? Math.round(Math.min(max, Math.max(min, value)))
      : fallback;
  }
  v.style = artworkStyles.find((x) => x === raw.style) ?? initial.style;
  v.mode = modes.find((x) => x === raw.mode) ?? initial.mode;
  v.quality = qualities.find((x) => x === raw.quality) ?? initial.quality;
  v.fps = raw.fps === 60 ? 60 : 30;
  v.reduced = raw.reduced === true;
  v.offline = raw.offline === true;
  for (const k of ["glow", "bass", "beat", "sensitivity", "intensity"] as const)
    v[k] = bound(raw[k], v[k]);
  for (const k of ["speed", "brightness", "contrast", "saturation"] as const)
    v[k] = bound(raw[k], v[k], k === "saturation" ? 0 : 10, 200);
  v.scale = bound(raw.scale, 100, 60, 130);
  v.radius = bound(raw.radius, 14, 0, 40);
  v.opacity = bound(raw.opacity, 100, 10);
  const styles = raw.styles as Art["styles"];
  for (const name of artworkStyles) {
    const obj = styles?.[name];
    if (!obj || typeof obj !== "object") continue;
    const c = { ...controls };
    for (const k of [
      "density",
      "size",
      "depth",
      "parallax",
      "distortion",
      "spacing",
      "quantize",
      "rotation",
      "rgb",
      "breathing",
    ] as const)
      c[k] = bound(
        obj[k],
        c[k],
        k === "size" || k === "density" ? 10 : 0,
        k === "size" ? 160 : 100,
      );
    c.pointer = obj.pointer === true;
    c.palette = palettes.find((p) => p === obj.palette) ?? "Artwork";
    if (typeof obj.ink === "string" && /^#[a-f0-9]{6}$/i.test(obj.ink))
      c.ink = obj.ink;
    v.styles[name] = c;
  }
  return v;
}
export function grid(style: Style, v: Art, width: number) {
  const d = (v.styles[style] ?? controls).density / 100;
  const max =
    style === "Point Cloud"
      ? 340
      : style === "Codestyle"
        ? 85
        : style === "Headliner"
          ? 62
          : style === "Microdots"
            ? 180
            : 95;
  const scale =
    style === "Pixel Art" ? 85 / (v.styles[style] ?? controls).size : 1;
  return Math.max(
    8,
    Math.round(
      Math.min(
        width / 2,
        max *
          d *
          scale *
          (v.quality === "Low" ? 0.65 : v.quality === "High" ? 1.35 : 1),
      ),
    ),
  );
}
export function split(length: number, percent: number) {
  const cut = Math.round((length * Math.max(0, Math.min(100, percent))) / 100);
  return [cut, length - cut];
}
export function sourceId(id: number | null, offline: boolean) {
  return offline ? null : id;
}
export function motion(
  v: Art,
  visible: boolean,
  reduced: boolean,
  silent: boolean,
) {
  const animate =
    visible && !reduced && !v.reduced && v.mode !== "Static" && v.intensity > 0;
  return {
    animate,
    sync: animate && v.mode === "Music reactive",
    fps: silent && v.mode === "Music reactive" ? 15 : v.fps,
  };
}
export function features(v: Art, a?: AudioFrame) {
  if (!a || a.status !== "active" || a.silent) return [0, 0, 0, 0, 0, 0];
  const gain = 1 + v.sensitivity * 0.11;
  const level = (x: number) => Math.min(1, Math.sqrt(Math.max(0, x) * gain));
  return [
    level((a.rms + a.loudness) / 2),
    (level(Math.sqrt(a.bands[0])) * v.bass) / 100,
    level(Math.sqrt(a.bands[2])),
    level(Math.sqrt(a.bands[4]) + Math.max(...a.spectrum) * 0.15),
    (a.strength * v.beat) / 100,
    a.confidence > 0.6 && a.bpm ? Math.min(1, a.bpm / 180) : 0,
  ];
}
export function raster(width: number, height: number, limit: number) {
  const scale = limit / Math.max(width, height, 1);
  return [
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale)),
  ];
}
export function pendingCover(status?: string) {
  return status === "Loading artwork" || status === "Waiting for track";
}
export function reveal(
  percent: number,
  width: number,
  height: number,
  horizontal = false,
) {
  const span = horizontal ? height : width;
  return 50 + ((percent - 50) * Math.max(width, height)) / span;
}
