import { useSyncExternalStore } from "react";
const storageKey = "lyricz.stage.v1";
export const rates = ["Adaptive", "30 FPS", "20 FPS"] as const;
type Options = {
  active: string;
  vertical: number;
  rate: (typeof rates)[number];
  offline: boolean;
};
export function normalizeStage(input?: Partial<Options> | null): Options {
  return {
    active:
      typeof input?.active === "string" && /^#[a-f0-9]{6}$/i.test(input.active)
        ? input.active
        : "#73e3d6",
    vertical:
      typeof input?.vertical === "number" && Number.isFinite(input.vertical)
        ? Math.max(-12, Math.min(12, input.vertical))
        : 0,
    rate: input?.rate && rates.includes(input.rate) ? input.rate : "Adaptive",
    offline: input?.offline === true,
  };
}
function read() {
  if (typeof window === "undefined") return normalizeStage();
  try {
    return normalizeStage(
      JSON.parse(localStorage.getItem(storageKey) ?? "null"),
    );
  } catch {
    return normalizeStage();
  }
}
let current = read();
const listeners = new Set<() => void>();
function sync(e: StorageEvent) {
  if (e.key === storageKey) {
    current = read();
    listeners.forEach((fn) => fn());
  }
}
function subscribe(fn: () => void) {
  if (!listeners.size) window.addEventListener("storage", sync);
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) window.removeEventListener("storage", sync);
  };
}
const snapshot = () => current;
export function useStageOptions() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
export function updateStage(patch: Partial<Options>) {
  current = normalizeStage({ ...current, ...patch });
  try {
    localStorage.setItem(storageKey, JSON.stringify(current));
  } catch {
    /* Session-only in storage-restricted previews. */
  }
  listeners.forEach((fn) => fn());
}
