import { preferences, type Preferences } from "./desktop/preferences.ts";
import {
  defaults as sceneDefaults,
  validateScene,
  type Scene,
} from "./background/model.ts";
import { lyricStyles, type modules } from "./catalogue.ts";

import {
  defaultVisual,
  validateVisual,
  type VisualPreferences,
} from "./visualSettings.ts";

import { defaultAppearance, type Appearance } from "./lyricAppearance.ts";

export const settingsKey = "lyricz.settings";
import {
  audioDefaults,
  audioPreferences,
  type AudioSettings,
} from "./audio.ts";
import {
  defaults as lightDefaults,
  normalizeLight,
  type Lighting,
} from "./lighting/model.ts";
import { initial, validateArt, type Art } from "./artwork/model.ts";
export const schemaVersion = 11;
export const lyricsProjectUrl = "https://github.com/APEXPRE123207/LyricZ";
export const themes = ["Dark", "Light", "System"] as const;
export const motionModes = ["System", "Reduced"] as const;
export const fonts = ["System sans", "Georgia", "Consolas"] as const;

type Module = (typeof modules)[number];

export type Settings = {
  desktop: Preferences;
  audio: AudioSettings;
  lyricsOnline: { enabled: boolean; contact: string };
  visual: VisualPreferences;
  players: { preferred: string | null; whitelist: string[] };
  theme: (typeof themes)[number];
  accent: string;
  motion: (typeof motionModes)[number];
  scale: number;
  enabled: Record<Module, boolean>;
  lyrics: Omit<Appearance, "font" | "reduced" | "amount" | "style"> & {
    styleIcons: boolean;
    amounts: Partial<Record<(typeof lyricStyles)[number], number>>;
    style: (typeof lyricStyles)[number];
    font: (typeof fonts)[number];
    offset: number;
    overlay: boolean;
  };
  lighting: Lighting;
  artwork: Art;
  scene: Scene;
};

export function defaultSettings(): Settings {
  return {
    desktop: preferences(null),
    theme: "Dark",
    audio: { ...audioDefaults },
    lyricsOnline: { enabled: true, contact: lyricsProjectUrl },
    visual: defaultVisual(),
    players: { preferred: null, whitelist: [] },
    accent: "#b6ee87",
    motion: "System",
    scale: 100,
    enabled: { Lyrics: true, Lighting: false, Artwork: true },
    lyrics: {
      style: "Ship",
      amounts: {},
      font: "System sans",
      size: 32,
      color: "#ffffff",
      opacity: 100,
      speed: 100,
      frequency: defaultAppearance.frequency,
      styleIcons: true,
      weight: defaultAppearance.weight,
      letterSpacing: defaultAppearance.letterSpacing,
      lineSpacing: defaultAppearance.lineSpacing,
      alignment: defaultAppearance.alignment,
      inactiveColor: defaultAppearance.inactiveColor,
      colorMode: defaultAppearance.colorMode,
      offset: 0,
      overlay: false,
    },
    lighting: { ...lightDefaults },
    scene: {
      ...sceneDefaults,
      profiles: [],
      choice: { ...sceneDefaults.choice },
    },
    artwork: { ...initial, styles: {} },
  };
}

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function choice<T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T,
): T {
  return options.find((option) => option === value) ?? fallback;
}
function number(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : fallback;
}
function color(value: unknown, fallback: string) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : fallback;
}
function bool(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

export function validateSettings(value: unknown): Settings {
  const data = record(value);
  const defaults = defaultSettings();
  const enabled = record(data.enabled);
  const players = record(data.players);
  const validId = (id: unknown): id is string =>
    typeof id === "string" &&
    id.length > 0 &&
    new TextEncoder().encode(id).length <= 512;
  const lyrics = record(data.lyrics);
  const amounts = record(lyrics.amounts);
  const online = record(data.lyricsOnline);
  const lighting = record(data.lighting);
  const artwork = record(data.artwork);
  return {
    desktop: preferences(data.desktop),
    visual: validateVisual(data.visual),
    audio: audioPreferences(record(data.audio)),
    lyricsOnline: {
      enabled: bool(online.enabled, defaults.lyricsOnline.enabled),
      contact:
        typeof online.contact === "string" && online.contact.length <= 200
          ? online.contact.trim() || lyricsProjectUrl
          : lyricsProjectUrl,
    },
    players: {
      preferred: validId(players.preferred) ? players.preferred : null,
      whitelist: Array.isArray(players.whitelist)
        ? [...new Set(players.whitelist.slice(0, 128).filter(validId))]
        : [],
    },
    theme: choice(data.theme, themes, defaults.theme),
    accent: color(data.accent, defaults.accent),
    motion: choice(data.motion, motionModes, defaults.motion),
    scale: number(data.scale, 85, 125, defaults.scale),
    enabled: {
      Lyrics: bool(enabled.Lyrics, defaults.enabled.Lyrics),
      Lighting: bool(enabled.Lighting, defaults.enabled.Lighting),
      Artwork: bool(enabled.Artwork, defaults.enabled.Artwork),
    },
    lyrics: {
      amounts: Object.fromEntries(
        lyricStyles.flatMap((name) => {
          const value = amounts[name];
          return typeof value === "number" && Number.isFinite(value)
            ? [[name, Math.round(Math.min(100, Math.max(10, value)))]]
            : [];
        }),
      ),
      style: choice(lyrics.style, lyricStyles, defaults.lyrics.style),
      font: choice(lyrics.font, fonts, defaults.lyrics.font),
      size: Math.round(number(lyrics.size, 16, 72, defaults.lyrics.size)),
      styleIcons: bool(lyrics.styleIcons, true),
      frequency: choice(
        lyrics.frequency,
        ["off", "low", "medium", "high"],
        "off",
      ),
      weight: Math.round(
        number(lyrics.weight, 300, 900, defaults.lyrics.weight),
      ),
      letterSpacing: Math.round(
        number(lyrics.letterSpacing, -80, 180, defaults.lyrics.letterSpacing),
      ),
      lineSpacing: Math.round(
        number(lyrics.lineSpacing, 105, 190, defaults.lyrics.lineSpacing),
      ),
      alignment: choice(lyrics.alignment, ["start", "center", "end"], "center"),
      inactiveColor: color(lyrics.inactiveColor, defaults.lyrics.inactiveColor),
      colorMode: choice(
        lyrics.colorMode,
        ["album", "custom"],
        color(lyrics.color, "#ffffff") !== "#ffffff" ? "custom" : "album",
      ),
      color: color(lyrics.color, defaults.lyrics.color),
      opacity: Math.round(
        number(lyrics.opacity, 10, 100, defaults.lyrics.opacity),
      ),
      speed: Math.round(number(lyrics.speed, 50, 200, defaults.lyrics.speed)),
      offset: Math.round(
        number(lyrics.offset, -10000, 10000, defaults.lyrics.offset),
      ),
      overlay: bool(lyrics.overlay, defaults.lyrics.overlay),
    },
    lighting: normalizeLight(lighting),
    artwork: validateArt(artwork),
    scene: validateScene(
      record(data.scene),
      !data.scene && record(record(data.visual).background).source === "black",
    ),
  };
}

export function encodeSettings(settings: Settings) {
  return JSON.stringify({ version: schemaVersion, settings });
}

export function decodeSettings(raw: string | null): {
  settings: Settings;
  notice: string;
  writable: boolean;
} {
  if (raw === null)
    return {
      settings: defaultSettings(),
      notice: "Using defaults",
      writable: true,
    };
  try {
    const envelope = record(JSON.parse(raw));
    if (
      typeof envelope.version === "number" &&
      envelope.version > schemaVersion
    ) {
      return {
        settings: defaultSettings(),
        notice: "Newer settings version detected at startup",
        writable: false,
      };
    }
    if (
      (envelope.version !== 1 &&
        envelope.version !== 2 &&
        envelope.version !== 3 &&
        envelope.version !== 4 &&
        envelope.version !== 5 &&
        envelope.version !== 6 &&
        envelope.version !== 7 &&
        envelope.version !== 8 &&
        envelope.version !== 9 &&
        envelope.version !== 10 &&
        envelope.version !== schemaVersion) ||
      !envelope.settings ||
      typeof envelope.settings !== "object" ||
      Array.isArray(envelope.settings)
    ) {
      throw new Error("Invalid settings envelope");
    }
    const settings = validateSettings(envelope.settings);
    const stored = record(envelope.settings);
    const oldLookup = record(stored.lyricsOnline);
    if (
      Number(envelope.version) < 11 &&
      oldLookup.enabled === false &&
      !oldLookup.contact
    ) {
      // The old default left both fields unset. Migrate that pair once.
      settings.lyricsOnline.enabled = true;
    }
    if (Number(envelope.version) < 10) settings.desktop.power = "Custom";
    if (Number(envelope.version) < 7) {
      const g = settings.visual.gradient;
      const old = defaultVisual().gradient;
      if (
        g.start !== old.start ||
        g.end !== old.end ||
        !g.albumColors ||
        g.thickness !== old.thickness ||
        g.glow !== old.glow ||
        g.intensity !== old.intensity
      ) {
        Object.assign(settings.lighting, {
          mode: g.albumColors ? "Album colors" : "Gradient",
          color: g.start,
          endColor: g.end,
          count: g.albumColors ? 3 : 2,
          thickness: g.thickness,
          glow: g.glow,
          intensity: g.intensity,
        });
      } else if (
        settings.lighting.thickness === 16 &&
        record(stored.lighting).thickness === 24
      ) {
        settings.lighting.thickness = lightDefaults.thickness;
      }
    }
    function matches(expected: unknown, actual: unknown): boolean {
      if (Array.isArray(expected))
        return (
          Array.isArray(actual) &&
          expected.length === actual.length &&
          expected.every((value, index) => matches(value, actual[index]))
        );
      if (expected !== null && typeof expected === "object") {
        const candidate = record(actual);
        return Object.entries(expected).every(([key, value]) =>
          matches(value, candidate[key]),
        );
      }
      return actual === expected;
    }
    return {
      settings,
      notice:
        envelope.version !== schemaVersion
          ? "Migrated previous preferences"
          : matches(settings, stored)
            ? "Loaded local preferences"
            : "Recovered invalid or missing preferences",
      writable: true,
    };
  } catch {
    return {
      settings: defaultSettings(),
      notice: "Recovered invalid settings using defaults",
      writable: true,
    };
  }
}

export function setModule(
  settings: Settings,
  module: Module,
  enabled: boolean,
): Settings {
  return { ...settings, enabled: { ...settings.enabled, [module]: enabled } };
}
