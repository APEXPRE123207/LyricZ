export const audioDefaults = {
  enabled: false,
  mode: "system" as "system" | "player",
  device: "",
  sensitivity: 50,
  smoothing: true,
  attack: 25,
  release: 250,
  rate: 30,
  resolution: 32 as 32 | 64,
};
export type AudioSettings = typeof audioDefaults;
export function audioPreferences(
  value: Record<string, unknown>,
): AudioSettings {
  const integer = (
    key: "rate" | "attack" | "release" | "sensitivity",
    min: number,
    max: number,
  ) => {
    const n = value[key];
    return typeof n === "number" && Number.isInteger(n) && n >= min && n <= max
      ? n
      : audioDefaults[key];
  };
  const device =
    typeof value.device === "string" &&
    new TextEncoder().encode(value.device).length <= 1024
      ? value.device
      : null;
  const validMode = value.mode === "player" || value.mode === "system";
  return {
    enabled: value.enabled === true && device !== null && validMode,
    mode: value.mode === "player" ? "player" : "system",
    device: device ?? "",
    sensitivity: integer("sensitivity", 0, 100),
    attack: integer("attack", 1, 250),
    release: integer("release", 20, 2000),
    smoothing: value.smoothing !== false,
    rate: integer("rate", 5, 60),
    resolution: value.resolution === 64 ? 64 : 32,
  };
}
export type Device = { id: string; name: string };
export type AudioFrame = {
  status:
    | "disabled"
    | "idle"
    | "starting"
    | "active"
    | "unsupported"
    | "disconnected";
  mode: AudioSettings["mode"];
  device: Device | null;
  timestampMs: number;
  sampleRate: number;
  rms: number;
  peak: number;
  loudness: number;
  peakHold: number;
  bands: [number, number, number, number, number];
  spectrum: number[];
  flux: number;
  beatId: number;
  strength: number;
  bpm: number | null;
  confidence: number;
  silent: boolean;
  frames: number;
  discontinuities: number;
  packetMs: number;
  analysisMs: number;
  updatesHz: number;
  consumers: number;
  error: string | null;
};
export function validFrame(frame: AudioFrame) {
  return (
    Array.isArray(frame?.bands) &&
    frame.bands.length === 5 &&
    Array.isArray(frame.spectrum) &&
    (frame.status === "active"
      ? [32, 64].includes(frame.spectrum.length)
      : frame.spectrum.length === 0) &&
    [
      frame.timestampMs,
      frame.rms,
      frame.peak,
      frame.loudness,
      frame.peakHold,
      frame.beatId,
      frame.strength,
      frame.confidence,
      frame.updatesHz,
      frame.analysisMs,
      frame.packetMs,
      frame.bpm ?? 0,
      ...frame.bands,
      ...frame.spectrum,
    ].every((n) => Number.isFinite(n) && n >= 0)
  );
}
