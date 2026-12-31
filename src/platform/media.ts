import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type Playback =
  "playing" | "paused" | "stopped" | "changing" | "unknown";
export type MediaAction =
  "play" | "pause" | "toggle" | "next" | "previous" | "seek";
export type PlayerPreferences = {
  preferred: string | null;
  whitelist: string[];
};
export type PlayerSession = {
  id: number;
  playerId: string;
  player: string;
  state: Playback;
};
export type Palette = {
  dominant: string;
  secondary: string;
  accent: string;
  background: string;
  foreground: string;
  stops: [string, string, string];
};
export type PlaybackClock = {
  positionMs: number;
  durationMs: number | null;
  seekMinMs: number;
  seekMaxMs: number;
  rate: number;
  valid: boolean;
};
export type MediaSnapshot = {
  revision: number;
  sampledAtMs?: number;
  connected: boolean;
  sessions: PlayerSession[];
  windowsCurrent: number | null;
  active: number | null;
  track: { title: string; artist: string; album: string } | null;
  generation: number;
  playback: Playback;
  controls: Record<MediaAction, boolean>;
  clock: PlaybackClock;
  artworkId: number | null;
  artworkStatus: string;
  palette: Palette;
  error: string | null;
};

export const getMedia = () => invoke<MediaSnapshot>("media_state");
export const listenMedia = (update: (snapshot: MediaSnapshot) => void) =>
  listen<MediaSnapshot>("media-state", (event) => update(event.payload));
export const setPlayerPreferences = (preferences: PlayerPreferences) =>
  invoke<void>("media_preferences", { preferences });
export const controlMedia = (
  session: number,
  generation: number,
  action: MediaAction,
  positionMs?: number,
) => invoke<void>("media_control", { session, generation, action, positionMs });
export const getArtwork = (id: number) =>
  invoke<ArrayBuffer>("media_artwork", { id });
