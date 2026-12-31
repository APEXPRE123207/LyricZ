import type { Playback, PlaybackClock } from "../platform/media";

// Convert cached native timestamps to the monotonic clock used for painting.
export function playbackAnchor(now: number, wall: number, sampledAt?: number) {
  const age = sampledAt ? wall - sampledAt : 0;
  return now - (age > 0 && age < 30000 ? age : 0);
}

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
