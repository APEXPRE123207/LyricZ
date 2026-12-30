export const presentationModes = [
  "Minimal Player",
  "Immersive Artwork",
  "Immersive Lyrics",
] as const;
export const edgeNames = ["Top", "Right", "Bottom", "Left"] as const;

export type Mode = "minimal" | "artwork" | "lyrics";
export type BackgroundSource =
  "black" | "album" | "localImage" | "localVideo" | "trackVideo";
export type Geometry = { x: number; y: number; width: number; height: number };
export type Background = {
  source: BackgroundSource;
  fit: "fit" | "fill";
  blur: number;
  dim: number;
  saturation: number;
  opacity: number;
};
export type Gradient = {
  edges: [boolean, boolean, boolean, boolean];
  thickness: number;
  intensity: number;
  glow: number;
  albumColors: boolean;
  start: string;
  end: string;
};
export type VisualPreferences = {
  mode: Mode;
  mini: Geometry | null;
  pinned: boolean;
  fullscreen: boolean;
  presentationMonitor: string | null;
  background: Background;
  clock: boolean;
  date: boolean;
  track: boolean;
  controls: boolean;
  lyricsMonitor: string | null;
  lyricsGeometry: Geometry;
  lyricsOpacity: number;
  lightingMonitor: string | null;
  gradient: Gradient;
  ambientLyrics: boolean;
  ambientLighting: boolean;
};

export function defaultGeometry(): Geometry {
  return { x: 160, y: 220, width: 640, height: 168 };
}

export function defaultVisual(): VisualPreferences {
  return {
    mode: "minimal",
    mini: null,
    pinned: false,
    fullscreen: false,
    presentationMonitor: null,
    background: {
      source: "album",
      fit: "fit",
      blur: 0,
      dim: 18,
      saturation: 100,
      opacity: 100,
    },
    clock: false,
    date: false,
    track: true,
    controls: true,
    lyricsMonitor: null,
    lyricsGeometry: defaultGeometry(),
    lyricsOpacity: 95,
    lightingMonitor: null,
    gradient: {
      edges: [true, true, true, true],
      thickness: 4,
      intensity: 65,
      glow: 30,
      albumColors: true,
      start: "#7461d7",
      end: "#da8b62",
    },
    ambientLyrics: true,
    ambientLighting: true,
  };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function integer(value: unknown, low: number, high: number, fallback: number) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= low &&
    value <= high
    ? value
    : fallback;
}

function boolean(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function monitor(value: unknown) {
  return typeof value === "string" &&
    value.trim() &&
    new TextEncoder().encode(value).length <= 256
    ? value
    : null;
}

function color(value: unknown, fallback: string) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}

export function validateVisual(value: unknown): VisualPreferences {
  const data = record(value);
  const m = record(data.mini);
  const defaults = defaultVisual();
  const geometry = record(data.lyricsGeometry);
  const background = record(data.background);
  const gradient = record(data.gradient);
  const edges = Array.isArray(gradient.edges) ? gradient.edges : [];
  return {
    pinned: data.pinned === true,
    mini: data.mini
      ? {
          x: integer(m.x, 0, 32000, 60),
          y: integer(m.y, 0, 32000, 60),
          width: integer(m.width, 320, 1200, 440),
          height: integer(m.height, 180, 1200, 460),
        }
      : null,
    mode:
      data.mode === "artwork" || data.mode === "lyrics" ? data.mode : "minimal",
    fullscreen: boolean(data.fullscreen, defaults.fullscreen),
    presentationMonitor: monitor(data.presentationMonitor),
    background: {
      source: background.source === "black" ? "black" : "album",
      fit: background.fit === "fill" ? "fill" : "fit",
      blur: integer(background.blur, 0, 36, defaults.background.blur),
      dim: integer(background.dim, 0, 90, defaults.background.dim),
      saturation: integer(
        background.saturation,
        0,
        200,
        defaults.background.saturation,
      ),
      opacity: integer(background.opacity, 0, 100, defaults.background.opacity),
    },
    clock: boolean(data.clock, defaults.clock),
    date: boolean(data.date, defaults.date),
    track: boolean(data.track, defaults.track),
    controls: boolean(data.controls, defaults.controls),
    lyricsMonitor: monitor(data.lyricsMonitor),
    lyricsGeometry: {
      x: integer(geometry.x, 0, 16000, defaults.lyricsGeometry.x),
      y: integer(geometry.y, 0, 16000, defaults.lyricsGeometry.y),
      width: integer(geometry.width, 240, 8000, defaults.lyricsGeometry.width),
      height: integer(
        geometry.height,
        100,
        8000,
        defaults.lyricsGeometry.height,
      ),
    },
    lyricsOpacity: integer(data.lyricsOpacity, 10, 100, defaults.lyricsOpacity),
    lightingMonitor: monitor(data.lightingMonitor),
    gradient: {
      edges: [
        boolean(edges[0], true),
        boolean(edges[1], true),
        boolean(edges[2], true),
        boolean(edges[3], true),
      ],
      thickness: integer(
        gradient.thickness,
        1,
        16,
        defaults.gradient.thickness,
      ),
      intensity: integer(
        gradient.intensity,
        0,
        100,
        defaults.gradient.intensity,
      ),
      glow: integer(gradient.glow, 0, 90, defaults.gradient.glow),
      albumColors: boolean(gradient.albumColors, defaults.gradient.albumColors),
      start: color(gradient.start, defaults.gradient.start),
      end: color(gradient.end, defaults.gradient.end),
    },
    ambientLyrics: boolean(data.ambientLyrics, defaults.ambientLyrics),
    ambientLighting: boolean(data.ambientLighting, defaults.ambientLighting),
  };
}
