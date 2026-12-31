import assert from "node:assert/strict";
import test from "node:test";
import { playbackAnchor, playbackPosition } from "../src/app/playbackClock.ts";

test("a late window projects from native sample time, including rate and pause", () => {
  const clock = { positionMs: 3000, durationMs: 15000, rate: 1.5, valid: true };
  const anchor = playbackAnchor(125, 100000, 96800);
  assert.equal(playbackPosition(clock, "playing", 125 - anchor), 7800);
  assert.equal(playbackPosition(clock, "paused", 125 - anchor), 3000);
  assert.equal(playbackAnchor(125, 100000, 100010), 125);
  assert.equal(playbackAnchor(125, 100000, 1), 125);
});

test("the frontend projects a native anchor only during playback", () => {
  const clock = { positionMs: 3000, durationMs: 5000, rate: 1.5, valid: true };
  assert.equal(playbackPosition(clock, "playing", 500), 3750);
  assert.equal(playbackPosition(clock, "playing", 5000), 5000);
  assert.equal(playbackPosition(clock, "paused", 1000), 3000);
  assert.equal(playbackPosition(clock, "playing", -100), 3000);
  assert.equal(
    playbackPosition({ ...clock, valid: false }, "playing", 1000),
    3000,
  );
});
