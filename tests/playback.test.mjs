import assert from "node:assert/strict";
import test from "node:test";
import { playbackPosition } from "../src/app/playbackClock.ts";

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
