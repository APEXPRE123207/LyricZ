export function unit(value: number) {
  return Math.max(0, Math.min(1, value));
}

export function interpolate(from: number, to: number, progress: number) {
  return from + (to - from) * unit(progress);
}

export function easeOutCubic(progress: number) {
  return 1 - (1 - unit(progress)) ** 3;
}

export function stagger(progress: number, index: number, spacing: number) {
  return unit(
    (progress - index * spacing) / Math.max(0.01, 1 - index * spacing),
  );
}

export function transitionProgress(
  position: number,
  start: number,
  speed: number,
  reduced: boolean,
  duration = 270,
) {
  return reduced
    ? 1
    : unit((position - start) / ((duration * 100) / Math.max(1, speed)));
}

export type Motion = {
  opacity: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
};
const still: Motion = { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0 };

export function interpolateMotion(
  from: Motion,
  to: Motion,
  fraction: number,
): Motion {
  const value = easeOutCubic(fraction);
  return {
    opacity: interpolate(from.opacity, to.opacity, value),
    x: interpolate(from.x, to.x, value),
    y: interpolate(from.y, to.y, value),
    scale: interpolate(from.scale, to.scale, value),
    rotation: interpolate(from.rotation, to.rotation, value),
  };
}

export function lineMotion(progress: number) {
  return {
    enter: interpolateMotion(
      { ...still, opacity: 0.58, y: 0.42 },
      still,
      progress,
    ),
    exit: interpolateMotion(
      still,
      { ...still, opacity: 0.72, y: -0.22 },
      progress,
    ),
  };
}

export function trackMotion(progress: number): Motion {
  return interpolateMotion({ ...still, opacity: 0.8, y: 0.2 }, still, progress);
}

export function wordEmphasis(progress: number | null) {
  return progress === null ? 1 : interpolate(0.84, 1, easeOutCubic(progress));
}

/** Starts with a synchronous paint. Each subsequent frame must be explicitly requested by the painter. */
export function runAnimation(
  paint: (now: number) => boolean,
  clock: {
    now(): number;
    request(callback: (now: number) => void): number;
    cancel(id: number): void;
  },
) {
  let pending: number | undefined;
  let cancelled = false;
  function tick(now: number) {
    pending = undefined;
    if (!cancelled && paint(now)) pending = clock.request(tick);
  }
  tick(clock.now());
  return () => {
    cancelled = true;
    if (pending !== undefined) clock.cancel(pending);
  };
}

// Only enhanced lyrics supply authentic word starts. Line-only cues get a short
// entrance cascade so the line is readable well before its final syllable.
export function wordArrival(
  position: number,
  lineStart: number,
  wordStart: number | null | undefined,
  index: number,
  count: number,
  speed: number,
  reduced: boolean,
) {
  const delay = Math.min(65, 420 / Math.max(1, count - 1)) * index;
  return easeOutCubic(
    transitionProgress(
      position,
      wordStart ?? lineStart + (delay * 100) / Math.max(1, speed),
      speed,
      reduced,
      220,
    ),
  );
}
