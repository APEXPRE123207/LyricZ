import type { MediaSnapshot } from "../../platform/media";
export const sources = [
  "Automatic",
  "Solid colour",
  "Album gradient",
  "Album artwork",
  "Animated artwork",
  "Local image",
  "Local video",
  "Track video",
  "Transparent",
] as const;
export const fields = ["Linear", "Radial", "Mesh", "Flow"] as const;
export const effects = [
  "Crossfade",
  "Through black",
  "Dissolve",
  "Immediate",
] as const;
export const scopes = ["Track", "Album", "Artist"] as const;
export const orders = [
  "Track · Album · Artist",
  "Track · Artist · Album",
  "Album · Track · Artist",
  "Album · Artist · Track",
  "Artist · Track · Album",
  "Artist · Album · Track",
] as const;
export type Scope = (typeof scopes)[number];
export type Track = MediaSnapshot["track"];
export type Choice = {
  source: (typeof sources)[number];
  image: string;
  video: string;
  color: string;
  second: string;
  third: string;
  custom: boolean;
  field: (typeof fields)[number];
};
export type Assignment = { scope: Scope; key: string; choice: Choice };
export const defaults = {
  enabled: true,
  choice: {
    source: "Automatic",
    image: "",
    video: "",
    color: "#141128",
    second: "#75408b",
    third: "#29b6ab",
    custom: false,
    field: "Flow",
  } as Choice,
  global: null as Choice | null,
  profiles: [] as Assignment[],
  order: orders[0] as (typeof orders)[number],
  transition: "Crossfade" as (typeof effects)[number],
  duration: 800,
  zoom: 100,
  x: 50,
  y: 50,
  brightness: 100,
  contrast: 100,
  parallax: 0,
  speed: 55,
  sensitivity: 65,
  videoRate: 100,
  pause: false,
  stretch: false,
  noise: true,
  mode: "Ambient" as "Ambient" | "Static" | "Music reactive",
  quality: "Balanced" as "Low" | "Balanced" | "High",
  fps: 30,
  maxVideo: 2160,
  reduced: false,
  smallCover: false,
  progress: false,
  vertical: 50,
  margin: 6,
};
export type Scene = typeof defaults;
function enumOf<T extends string>(values: readonly T[], input: unknown) {
  return values.find((x) => x === input) ?? values[0];
}
function choice(input: Partial<Choice> | undefined): Choice {
  const c = { ...defaults.choice };
  c.source = enumOf(sources, input?.source);
  c.field = fields.find((v) => v === input?.field) ?? "Flow";
  for (const k of ["image", "video", "color", "second", "third"] as const) {
    const val = input?.[k];
    if (
      typeof val === "string" &&
      (k === "image" || k === "video"
        ? /^[a-f0-9]{32}$/
        : /^#[0-9a-f]{6}$/i
      ).test(val)
    )
      c[k] = val;
  }
  c.custom = input?.custom === true;
  return c;
}
export function validateScene(
  raw: Record<string, unknown>,
  legacyBlack = false,
): Scene {
  const v = {
    ...defaults,
    choice: choice(raw.choice as Choice),
    profiles: [] as Assignment[],
  };
  const global = choice(raw.global as Choice);
  if (!["Automatic", "Track video", "Transparent"].includes(global.source))
    v.global = global;
  if (legacyBlack) {
    v.choice.source = "Solid colour";
    v.choice.color = "#060608";
  }
  for (const k of [
    "enabled",
    "noise",
    "stretch",
    "pause",
    "reduced",
    "smallCover",
    "progress",
  ] as const)
    if (typeof raw[k] === "boolean") v[k] = raw[k];
  v.mode = enumOf(["Ambient", "Static", "Music reactive"] as const, raw.mode);
  v.quality = enumOf(["Balanced", "Low", "High"] as const, raw.quality);
  v.order = enumOf(orders, raw.order);
  v.transition = enumOf(effects, raw.transition);
  v.fps = raw.fps === 60 ? 60 : 30;
  v.maxVideo =
    raw.maxVideo === 720 || raw.maxVideo === 1080 ? raw.maxVideo : 2160;
  const bounds = {
    duration: [0, 4000],
    zoom: [50, 220],
    x: [0, 100],
    y: [0, 100],
    brightness: [10, 200],
    contrast: [0, 200],
    parallax: [0, 100],
    speed: [5, 200],
    sensitivity: [0, 100],
    videoRate: [25, 200],
    vertical: [20, 80],
    margin: [0, 18],
  };
  for (const k of Object.keys(bounds) as (keyof typeof bounds)[]) {
    const n = raw[k];
    if (typeof n === "number" && Number.isFinite(n))
      v[k] = Math.max(bounds[k][0], Math.min(bounds[k][1], Math.round(n)));
  }
  if (Array.isArray(raw.profiles))
    for (const a of raw.profiles.slice(0, 300)) {
      if (
        scopes.includes(a?.scope) &&
        typeof a.key === "string" &&
        a.key.length > 0 &&
        a.key.length <= 1024
      ) {
        const c = choice(a.choice);
        if (c.source !== "Transparent" && c.source !== "Automatic")
          v.profiles.push({ key: a.key, scope: a.scope, choice: c });
      }
    }
  return v;
}
export function identity(scope: Scope, track?: Track) {
  if (!track) return "";
  const id =
    scope === "Track"
      ? track.title
      : scope === "Artist"
        ? track.artist
        : track.album;
  if (!id?.trim()) return "";
  return JSON.stringify(
    [id, scope === "Artist" ? "" : track.artist].map((x) =>
      (x ?? "").normalize("NFC").trim().toLowerCase(),
    ),
  );
}

// Estimate cover luminance once per palette. No GPU readback or video sampling.
export function readingShade(
  colors: string[],
  dim: number,
  brightness: number,
  detail: boolean,
) {
  const peak = colors.reduce((value, hex) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return value;
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return Math.max(value, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
  }, 0);
  return Math.min(
    0.58,
    Math.max(0, (detail ? 0.28 : 0) + peak * brightness * 0.0055 - dim * 0.006),
  );
}
export interface TrackVideoProvider {
  resolve(track: Track, profiles: Assignment[]): string | undefined;
}
export const localProvider: TrackVideoProvider = {
  resolve: (track, profiles) =>
    profiles.find(
      (p) =>
        p.scope === "Track" &&
        p.key === identity("Track", track) &&
        ["Local video", "Track video"].includes(p.choice.source),
    )?.choice.video,
};
export function resolve(
  v: Scene,
  track?: Track,
  provider = localProvider,
): Choice {
  let c = v.choice;
  if (c.source === "Automatic") {
    for (const scope of v.order.split(" · ") as Scope[]) {
      const match = v.profiles.find(
        (p) => p.scope === scope && identity(scope, track) === p.key,
      );
      if (match) {
        c = match.choice;
        break;
      }
    }
    if (c.source === "Automatic")
      return v.global ?? { ...c, source: "Animated artwork" };
  }
  if (c.source === "Track video")
    return { ...c, video: provider.resolve(track ?? null, v.profiles) ?? "" };
  return c;
}
export function asset(c: Choice) {
  return c.source === "Local image"
    ? c.image
    : c.source === "Local video" || c.source === "Track video"
      ? c.video
      : undefined;
}
export function fallback(c: Choice): Choice {
  return { ...c, source: "Animated artwork" };
}
export function coverPlacement(
  mode: "minimal" | "lyrics" | "artwork",
  source: Choice["source"] | undefined,
  enabled: boolean,
) {
  if (!enabled || mode === "minimal" || source === "Transparent") return "none";
  if (source === "Album artwork" || source === "Animated artwork")
    return "scene";
  if (
    mode === "artwork" ||
    !source ||
    source === "Solid colour" ||
    source === "Album gradient"
  )
    return "foreground";
  return "none";
}
export function duration(v: Scene, reduced: boolean) {
  return reduced || v.reduced || v.transition === "Immediate" ? 0 : v.duration;
}
export function shouldPlay(
  v: Scene,
  visible: boolean,
  paused: boolean,
  reduced: boolean,
) {
  return (
    visible &&
    !reduced &&
    !v.reduced &&
    v.mode !== "Static" &&
    !(v.pause && paused)
  );
}
