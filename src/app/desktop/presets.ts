import {
  defaultSettings,
  validateSettings,
  decodeSettings,
  type Settings,
} from "../settings.ts";
export type Look = Pick<
  Settings,
  "visual" | "lyrics" | "lighting" | "artwork" | "scene" | "enabled"
>;
export type Preset = { name: string; look: Look };
export function capture(name: string, s: Settings): Preset {
  const { visual, lyrics, lighting, artwork, scene, enabled } = s;
  return {
    name: name.trim().slice(0, 60),
    look: {
      visual,
      lyrics,
      lighting,
      artwork,
      scene: { ...scene, profiles: [] },
      enabled,
    },
  };
}
export function applyPreset(s: Settings, p: Preset): Settings {
  return {
    ...s,
    ...p.look,
    scene: { ...p.look.scene, profiles: s.scene.profiles },
    visual: {
      ...p.look.visual,
      lyricsMonitor: s.visual.lyricsMonitor,
      lightingMonitor: s.visual.lightingMonitor,
      presentationMonitor: s.visual.presentationMonitor,
    },
  };
}
export function portable(p: Preset): Preset {
  const value = structuredClone(p);
  const { visual, scene } = value.look;
  visual.presentationMonitor =
    visual.lyricsMonitor =
    visual.lightingMonitor =
      null;
  scene.profiles = [];
  scene.global = null;
  scene.choice.video = scene.choice.image = "";
  if (
    ["Track video", "Local video", "Local image"].includes(scene.choice.source)
  )
    scene.choice.source = "Animated artwork";
  return value;
}
export function parsePreset(raw: unknown, external = false) {
  const p = raw as Preset;
  if (
    typeof p?.name !== "string" ||
    !p.name.trim() ||
    !p.look?.artwork ||
    !p.look.lyrics ||
    !p.look.lighting ||
    !p.look.visual ||
    !p.look.enabled ||
    !p.look.scene
  )
    throw Error("Invalid preset");
  const result = capture(p.name, validateSettings(p.look));
  return external ? portable(result) : result;
}
export function importConfig(raw: string, previous: Settings) {
  const input = JSON.parse(raw);
  const parsed = decodeSettings(raw);
  if (
    !parsed.writable ||
    !Number.isInteger(input?.version) ||
    !input.settings?.visual ||
    !input.settings.lyrics ||
    !input.settings.enabled
  )
    throw Error("Invalid or incompatible configuration");
  if (
    !input.settings.lyrics?.style ||
    !input.settings.audio ||
    !input.settings.artwork
  )
    throw Error("Missing settings sections");
  const s = parsed.settings;
  // Import never grants consent or changes machine-specific registrations.
  s.audio = {
    ...s.audio,
    enabled: previous.audio.enabled,
    device: previous.audio.device,
  };
  s.lyricsOnline = previous.lyricsOnline;
  s.desktop = {
    ...s.desktop,
    keys: previous.desktop.keys,
    awake: previous.desktop.awake,
    startHidden: previous.desktop.startHidden,
    allowFullscreen: previous.desktop.allowFullscreen,
    restorePresentation: previous.desktop.restorePresentation,
    onboarded: true,
  };
  return s;
}
export function starters() {
  const names = [
    "Minimal",
    "Cinematic",
    "Retro Terminal",
    "Cosmic",
    "Midnight",
    "Particle Dream",
    "Desktop Ambient",
    "Focus",
  ];
  return names.map((name, i) => {
    const s = defaultSettings();
    s.visual.mode = i === 0 ? "minimal" : "lyrics";
    s.enabled.Lighting = i !== 7;
    s.lyrics.style = (
      [
        "Silk",
        "Fisheye",
        "Codestyle",
        "Constellation",
        "Wall",
        "Magnetic Rose",
        "Ship",
        "Silk",
      ] as const
    )[i];
    s.lighting.effect = (
      [
        "Minimal Rim",
        "Ambient Glow",
        "Spectrum Edge",
        "Aurora",
        "Orbit",
        "Beat Ripple",
        "Fluid Wave",
        "Minimal Rim",
      ] as const
    )[i];
    s.lyrics.weight = [550, 740, 520, 620, 820, 690, 580, 500][i];
    s.lyrics.size = [27, 36, 28, 33, 38, 31, 26, 23][i];
    s.lyrics.amounts[s.lyrics.style] = [32, 63, 72, 78, 44, 86, 38, 10][i];
    s.lighting.intensity = [25, 50, 65, 72, 19, 80, 52, 0][i];
    s.artwork.style = (
      [
        "Original",
        "Liquid",
        "Codestyle",
        "Point Cloud",
        "Original",
        "Microdots",
        "Stitch",
        "Original",
      ] as const
    )[i];
    s.scene.choice.source = (
      [
        "Solid colour",
        "Animated artwork",
        "Animated artwork",
        "Album gradient",
        "Solid colour",
        "Animated artwork",
        "Transparent",
        "Solid colour",
      ] as const
    )[i];
    s.visual.background.dim = [25, 44, 40, 32, 62, 45, 0, 85][i];
    if (i === 2) {
      s.lyrics.font = "Consolas";
      s.lyrics.colorMode = "custom";
      s.lyrics.color = "#70ffb1";
    }
    if (i === 6) {
      s.visual.ambientLyrics = false;
      s.enabled.Lyrics = false;
    }
    if (i === 7) {
      s.lyrics.frequency = "off";
      s.lyrics.size = 23;
      s.artwork.mode = "Static";
      s.scene.reduced = true;
      s.lyrics.amounts.Silk = 10;
    }
    return capture(name, s);
  });
}
export function effective(s: Settings, battery: boolean, paused: boolean) {
  const d = s.desktop,
    save = d.power === "Power Saver" || (battery && d.battery);
  const freeze = paused && d.pause;
  const balanced = d.power === "Balanced";
  const speed = d.power === "Performance";
  const quality = save
    ? "Low"
    : speed
      ? "High"
      : balanced
        ? "Balanced"
        : undefined;
  const fps = save || balanced ? 30 : speed ? 60 : undefined;
  const reduced = freeze || s.motion === "Reduced";
  return {
    ...s,
    audio: save ? { ...s.audio, rate: Math.min(15, s.audio.rate) } : s.audio,
    lighting: {
      ...s.lighting,
      quality: quality ?? s.lighting.quality,
      fps: fps ?? s.lighting.fps,
      paused: freeze ? ("Hold" as const) : s.lighting.paused,
      silent: d.dim ? ("Dim" as const) : s.lighting.silent,
      reduced: reduced || s.lighting.reduced,
    },
    artwork: {
      ...s.artwork,
      fps: fps ?? s.artwork.fps,
      quality: quality ?? s.artwork.quality,
      reduced: reduced || s.artwork.reduced,
    },
    scene: {
      ...s.scene,
      quality: quality ?? s.scene.quality,
      fps: fps ?? s.scene.fps,
      reduced: reduced || s.scene.reduced,
      parallax: save ? 0 : s.scene.parallax,
    },
  } satisfies Settings;
}
