import type { Playback, PlaybackClock } from "../platform/media";

export function playbackPosition(
  clock: PlaybackClock,
  state: Playback,
  elapsedMs: number,
) {
  const advance =
    state === "playing" && clock.valid
      ? Math.max(elapsedMs, 0) * clock.rate
      : 0;
  return Math.min(
    Math.max(clock.positionMs + advance, 0),
    clock.durationMs ?? Infinity,
  );
}
