import { lightingEffects } from "../catalogue.ts";
import type { AudioFrame } from "../audio";
export const motions = ["Music Sync", "Ambient", "Static"] as const;
export const behaviors = ["Continue", "Dim", "Hold", "Off"] as const;
export const qualities = ["Low", "Balanced", "High"] as const;
export const defaults = {
  effect: lightingEffects[0] as (typeof lightingEffects)[number],
  mode: "Album colors" as "Album colors" | "Solid" | "Gradient",
  color: "#703aff",
  middle: "#fc4094",
  endColor: "#20ddff",
  count: 3,
  primary: 100,
  secondary: 100,
  third: 100,
  brightness: 88,
  saturation: 115,
  intensity: 76,
  thickness: 4,
  glow: 76,
  opacity: 86,
  corner: 65,
  motion: "Ambient" as (typeof motions)[number],
  speed: 65,
  sensitivity: 60,
  bass: 65,
  beat: 50,
  attack: 70,
  release: 460,
  amount: 65,
  transition: 1400,
  paused: "Dim" as (typeof behaviors)[number],
  silent: "Dim" as (typeof behaviors)[number],
  missing: "Continue" as (typeof behaviors)[number],
  quality: "Balanced" as (typeof qualities)[number],
  fps: 30,
  adaptive: true,
  reduced: false,
};
export type Lighting = typeof defaults;
export const limits = {
  count: [1, 3],
  primary: [0, 100],
  secondary: [0, 100],
  third: [0, 100],
  brightness: [0, 100],
  saturation: [0, 180],
  intensity: [0, 100],
  thickness: [1, 16],
  glow: [0, 180],
  opacity: [0, 100],
  corner: [0, 100],
  speed: [5, 200],
  sensitivity: [0, 100],
  bass: [0, 100],
  beat: [0, 100],
  attack: [15, 500],
  release: [80, 2000],
  amount: [0, 100],
  transition: [0, 6000],
};
const legacy: Record<string, string> = {
  "Screen edge": "Ambient Glow",
  "Border glow": "Ambient Glow",
  "Ambient wave": "Fluid Wave",
  "Orbit ring": "Orbit",
  Equalizer: "Spectrum Edge",
};
export function normalizeLight(raw: Record<string, unknown>): Lighting {
  const v = { ...defaults };
  for (const k of Object.keys(limits) as (keyof typeof limits)[]) {
    const n = raw[k];
    const [lo, hi] = limits[k];
    if (typeof n === "number" && Number.isFinite(n))
      v[k] = Math.max(lo, Math.min(hi, Math.round(n)));
  }
  for (const k of ["color", "middle", "endColor"] as const) {
    const hex = raw[k];
    if (typeof hex === "string" && /^#[a-f\d]{6}$/i.test(hex)) v[k] = hex;
  }
  const effect = String(raw.effect);
  v.effect =
    lightingEffects.find((x) => x === (legacy[effect] ?? effect)) ??
    defaults.effect;
  if (raw.mode === "Solid" || raw.mode === "Gradient") v.mode = raw.mode;
  if (v.mode === "Solid") v.count = 1;
  else if (v.mode === "Gradient" && raw.count === undefined) v.count = 2;
  v.motion = motions.find((x) => x === raw.motion) ?? v.motion;
  v.quality = qualities.find((x) => x === raw.quality) ?? v.quality;
  v.fps = raw.fps === 60 ? 60 : 30;
  v.adaptive = raw.adaptive !== false;
  v.reduced = raw.reduced === true;
  for (const k of ["paused", "silent", "missing"] as const)
    v[k] = behaviors.find((x) => x === raw[k]) ?? v[k];
  return v;
}
export const mix = (a: number, b: number, t: number) =>
  a + (b - a) * Math.min(1, Math.max(0, t));
export function palette(v: Lighting, album?: string[]) {
  const auto = v.mode === "Album colors" && album;
  const source = auto || [v.color, v.middle, v.endColor];
  const order =
    v.count === 1 ? [0, 0, 0] : v.count === 2 ? [0, 2, 0] : [0, 1, 2];
  return order.flatMap((i) => {
    const rgb = [1, 3, 5].map(
      (k) => parseInt(source[i].slice(k, k + 2), 16) / 255,
    );
    const peak = Math.max(...rgb);
    if (auto && peak < 0.04) rgb.fill(0.45);
    const avg = (rgb[0] + rgb[1] + rgb[2]) / 3;
    const gain = auto
      ? Math.min(3, 0.95 / Math.max(0.01, ...rgb))
      : [v.primary, v.secondary, v.third][i] / 100;
    return rgb.map((x) =>
      Math.min(
        1,
        Math.max(
          0,
          ((avg + ((x - avg) * v.saturation) / 100) * gain * v.brightness) /
            100,
        ),
      ),
    );
  });
}
export function behavior(v: Lighting, playback: string, quiet: boolean) {
  if (v.motion !== "Music Sync") return "Continue";
  if (playback === "missing" && v.missing !== "Continue") return v.missing;
  if (playback === "paused" || playback === "stopped") return v.paused;
  return quiet ? v.silent : "Continue";
}
export function response(v: Lighting, a?: AudioFrame) {
  const gain = 1 + v.sensitivity * 0.11;
  const scale = (x: number) => Math.min(1, Math.sqrt(Math.max(0, x) * gain));
  if (!a || a.status !== "active") return Array<number>(14).fill(0);
  const bins = Array.from({ length: 8 }, (_, i) => {
    const width = a.spectrum.length / 8;
    let sum = 0;
    for (let j = i * width; j < (i + 1) * width; j++) sum += a.spectrum[j];
    return scale(sum);
  });
  return [
    scale((a.loudness + a.rms) * 0.5),
    (scale(Math.sqrt(a.bands[0])) * v.bass) / 100,
    scale(Math.sqrt(a.bands[2])),
    scale(Math.sqrt(a.bands[4])),
    (a.strength * v.beat) / 100,
    a.confidence > 0.6 && a.bpm ? Math.min(1, a.bpm / 180) : 0,
    ...bins,
  ];
}
export const smooth = (a: number, b: number, ms: number, v: Lighting) =>
  mix(a, b, 1 - Math.exp(-ms / (b > a ? v.attack : v.release)));
export function schedule(
  visible: boolean,
  v: Lighting,
  quiet: boolean,
  reduced: boolean,
) {
  const sync = visible && v.motion === "Music Sync";
  return {
    sync,
    animate:
      visible &&
      !reduced &&
      !v.reduced &&
      v.motion !== "Static" &&
      v.amount > 0,
    fps: sync && quiet ? Math.min(v.fps, 12) : v.fps,
  };
}

// Keep a cadence across uneven animation callbacks. Never replay missed frames.
export function nextDeadline(now: number, due: number, interval: number) {
  return due > 0 && Math.abs(now - due) < interval
    ? due + interval
    : now + interval;
}
