import { lyricStyles, lightingEffects, artworkStyles } from "../catalogue.ts";
export const groups = [lyricStyles, lightingEffects, artworkStyles] as const;
export const shortcuts = {
  hide: "H",
  open: "O",
  lyrics: "L",
  lighting: "G",
  background: "B",
  immersive: "I",
  mini: "M",
  cycleLyrics: "J",
  cycleLighting: "K",
  cycleArtwork: "A",
  play: "P",
};
export type Command = keyof typeof shortcuts;
export const labels: Record<Command, string> = {
  hide: "Emergency Hide All",
  open: "Open Control Centre",
  lyrics: "Floating lyrics",
  lighting: "Desktop lighting",
  background: "Background",
  immersive: "Immersive presentation",
  mini: "Minimal Player",
  cycleLyrics: "Next lyrics style",
  cycleLighting: "Next lighting effect",
  cycleArtwork: "Next artwork",
  play: "Play or pause",
};
export const commands = Object.keys(shortcuts) as Command[];
export const profiles = [
  "Balanced",
  "Performance",
  "Power Saver",
  "Custom",
] as const;
export const clicks = [
  "open",
  "mini",
  "play",
  "lyrics",
  "lighting",
  "hide",
  "none",
] as const;
export const idleModes = [
  "Keep visuals",
  "Hide visuals",
  "Use inactivity timer",
] as const;
export const defaults = {
  onboarded: false,
  close: false,
  startHidden: false,
  restore: false,
  restorePresentation: false,
  allowFullscreen: false,
  waitForMusic: true,
  showLyrics: false,
  showLighting: false,
  resume: false,
  stop: false,
  timeout: 0,
  missing: idleModes[0] as (typeof idleModes)[number],
  pause: false,
  dim: true,
  power: profiles[0] as (typeof profiles)[number],
  battery: false,
  awake: false,
  single: "open" as (typeof clicks)[number],
  double: "mini" as (typeof clicks)[number],
  keys: Object.fromEntries(
    commands.map((k) => [k, "Ctrl+Alt+Shift+" + shortcuts[k]]),
  ) as Record<Command, string>,
  favourites: [[], [], []] as string[][],
  compact: false,
  autoHide: false,
  seek: true,
};
export type Preferences = typeof defaults;
export function preferences(input: unknown) {
  const data = (input ?? {}) as Preferences,
    v = { ...defaults, keys: { ...defaults.keys } };
  for (const k of Object.keys(defaults) as (keyof Preferences)[])
    if (typeof defaults[k] === "boolean" && typeof data[k] === "boolean")
      Object.assign(v, { [k]: data[k] });
  for (const k of commands) {
    const value = data.keys?.[k];
    if (
      typeof value === "string" &&
      (value === "" ||
        /^(?:(?:Ctrl|Alt|Shift)\+){2,3}(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(
          value,
        ))
    )
      v.keys[k] = value;
  }
  v.favourites = groups.map((items, i) => {
    const list = data.favourites?.[i];
    return Array.isArray(list)
      ? [
          ...new Set(
            list.filter((x) => (items as readonly string[]).includes(x)),
          ),
        ]
      : [];
  });
  if (profiles.includes(data.power)) v.power = data.power;
  if (idleModes.includes(data.missing)) v.missing = data.missing;
  for (const k of ["single", "double"] as const)
    if (clicks.includes(data[k])) v[k] = data[k];
  if (Number.isInteger(data.timeout))
    v.timeout = Math.max(0, Math.min(120, data.timeout));
  return v;
}
export function cycle(options: readonly string[], current: string) {
  return options[(options.indexOf(current) + 1) % options.length];
}
export function playbackActions(
  v: Preferences,
  playing: boolean,
  missing: boolean,
  blocked: boolean,
  enabled: boolean[],
) {
  if (blocked) return [];
  if (playing)
    return [
      v.showLyrics || (v.resume && enabled[0]) ? "showLyrics" : "",
      v.showLighting || (v.resume && enabled[1]) ? "showLighting" : "",
    ].filter(Boolean);
  return (missing ? v.missing === "Hide visuals" : v.stop) ? ["hideAll"] : [];
}
