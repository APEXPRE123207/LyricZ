import type { Playback, PlaybackClock } from "../../platform/media";
import {
  currentCue,
  effectivePosition,
  type Cue,
  type lyricsIndex,
} from "../lyricTiming.ts";
import { playbackPosition } from "../playbackClock.ts";
import { unit } from "./animation.ts";

export const emptyCue: Cue = {
  previous: -1,
  line: -1,
  next: -1,
  word: -1,
  boundary: Infinity,
};

export type Offsets = { file: number; global: number; track: number };
export type Anchor = {
  clock: PlaybackClock;
  playback: Playback;
  receivedAt: number;
};
export type Frame = {
  cue: Cue;
  position: number;
  mediaPosition: number;
  playback: Playback;
  rate: number;
  lineProgress: number | null;
  wordProgress: number | null;
  untilBoundary: number;
};

function progress(
  position: number,
  start: number,
  end: number | null | undefined,
) {
  return end != null && end > start
    ? unit((position - start) / (end - start))
    : null;
}

export function sampleFrame(
  index: ReturnType<typeof lyricsIndex>,
  anchor: Anchor | undefined,
  offsets: Offsets,
  now: number,
): Frame {
  if (!anchor?.clock.valid) {
    return {
      cue: emptyCue,
      position: 0,
      mediaPosition: 0,
      playback: "unknown",
      rate: 0,
      lineProgress: null,
      wordProgress: null,
      untilBoundary: Infinity,
    };
  }
  const { clock, playback } = anchor;
  const raw = playbackPosition(clock, playback, now - anchor.receivedAt);
  const position = effectivePosition(
    raw,
    offsets.file,
    offsets.global,
    offsets.track,
  );
  const remaining = (clock.durationMs ?? Infinity) - raw;
  const ended = playback === "stopped" || remaining <= 0;
  const cue = currentCue(index, position, ended);
  const line = index.lines[cue.line];
  const word = line?.tokens[cue.word];
  return {
    cue,
    position,
    mediaPosition: raw,
    playback,
    rate: clock.rate,
    lineProgress: line
      ? progress(
          position,
          line.startMs,
          line.endMs ?? index.lines[cue.line + 1]?.startMs,
        )
      : null,
    wordProgress:
      word?.startMs != null
        ? progress(position, word.startMs, word.endMs)
        : null,
    untilBoundary:
      playback === "playing" && clock.rate > 0 && !ended
        ? Math.min(cue.boundary - position, remaining) / clock.rate
        : Infinity,
  };
}

export function sameCue(a: Cue, b: Cue) {
  return (
    a.previous === b.previous &&
    a.line === b.line &&
    a.next === b.next &&
    a.word === b.word
  );
}
