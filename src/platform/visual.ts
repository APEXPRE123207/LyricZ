import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Geometry, VisualPreferences } from "../app/visualSettings";

export type VisualConfig = Omit<
  VisualPreferences,
  "ambientLyrics" | "ambientLighting"
> & { reduced: boolean };
export type Display = {
  id: string;
  name: string;
  primary: boolean;
  bounds: Geometry;
  workArea: Geometry;
  scale: number;
  logicalWidth: number;
  logicalHeight: number;
};
export type VisualAction =
  | "resume"
  | "openPresentation"
  | "exitPresentation"
  | "escapePresentation"
  | "showLyrics"
  | "hideLyrics"
  | "editLyrics"
  | "saveLyrics"
  | "cancelLyrics"
  | "showLighting"
  | "hideLighting"
  | "ambientDesktop"
  | "hideAll";
export type VisualView = {
  suppressed: boolean;
  revision: number;
  config: VisualConfig;
  displays: Display[];
  visibility: {
    presentation: boolean;
    lyrics: boolean;
    lighting: boolean;
    editing: boolean;
  };
  fullscreen: boolean;
  inlineLighting: boolean;
  saveRevision: number;
  shortcut: boolean;
  error: string | null;
};

export const readVisuals = () => invoke<VisualView>("visual_read");
export const configureVisuals = (config: VisualConfig) =>
  invoke<VisualView>("visual_config", { config });
export const listenVisuals = (update: (state: VisualView) => void) =>
  listen<VisualView>("visual-state", (event) => update(event.payload));
export const actVisual = (
  action: VisualAction,
  config?: VisualConfig,
  ambient?: [boolean, boolean],
  automatic = false,
) =>
  invoke<VisualView>("visual_action", { action, config, ambient, automatic });
