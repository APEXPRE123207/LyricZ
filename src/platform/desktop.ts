import { getVersion } from "@tauri-apps/api/app";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

export const isDesktop = isTauri;
export const getDesktopVersion = getVersion;
export const desktopWindow = getCurrentWindow;

export function checkBackend(): Promise<string> {
  return invoke<string>("backend_status");
}

export function operatingSystem() {
  return navigator.platform.startsWith("Win")
    ? "Windows"
    : navigator.platform || "Unavailable";
}
