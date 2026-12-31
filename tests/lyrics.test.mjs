import assert from "node:assert/strict";
import test from "node:test";
import {
  currentCue,
  effectivePosition,
  lyricsIndex,
} from "../src/app/lyricTiming.ts";
import { playbackPosition } from "../src/app/playbackClock.ts";
import { decodeSettings, defaultSettings } from "../src/app/settings.ts";

const row = (startMs, endMs, tokens = [], gap = false) => ({
  startMs,
  endMs,
  tokens,
  gap,
});
const doc = {
  lines: [
    row(1000, 2900, [
      { startMs: null, text: " " },
      { startMs: 1100, endMs: 1600, text: "One " },
      { startMs: 1850, endMs: 2200, text: "light" },
    ]),
    row(3500, null, [], true),
    row(6500, null),
  ],
};
const indexed = lyricsIndex(doc);

test("authentic word cues and instrumental gaps respect supplied ends", () => {
  assert.equal(currentCue(indexed, 900).line, -1);
  assert.equal(currentCue(indexed, 1200).word, 1);
  assert.equal(currentCue(indexed, 1720).word, -1);
  assert.equal(currentCue(indexed, 1850).word, 2);
  assert.equal(currentCue(indexed, 1850).boundary, 2200);
  assert.equal(currentCue(indexed, 3000).line, -1);
  assert.equal(currentCue(indexed, 5000).line, -1);
  assert.equal(currentCue(indexed, 6600).line, 2);
  assert.equal(currentCue(indexed, 6600, true).line, -1);
});

test("seeking backward or forward selects from the authoritative position", () => {
  assert.equal(currentCue(indexed, 6900).line, 2);
  const rewound = currentCue(indexed, 1200);
  assert.deepEqual(
    [rewound.previous, rewound.line, rewound.next, rewound.word],
    [-1, 0, 1, 1],
  );
});

test("paused clock remains still, playback rate resumes projection and offsets advance lyrics", () => {
  const clock = { positionMs: 550, durationMs: 12000, rate: 1.5, valid: true };
  const position = (state, elapsed) =>
    effectivePosition(playbackPosition(clock, state, elapsed), 100, 200, -50);
  assert.equal(position("paused", 1000), 800);
  assert.equal(currentCue(indexed, position("paused", 1000)).line, -1);
  assert.equal(position("playing", 300), 1250);
  assert.equal(currentCue(indexed, position("playing", 300)).word, 1);
});

test("version 3 migrates artwork settings and calibration with default lyrics lookup", () => {
  const old = defaultSettings();
  delete old.lyricsOnline;
  old.visual.mode = "lyrics";
  old.lyrics.offset = -650;
  const v4 = decodeSettings(JSON.stringify({ version: 3, settings: old }));
  assert.match(v4.notice, /Migrated/);
  assert.deepEqual(v4.settings.lyricsOnline, defaultSettings().lyricsOnline);
  assert.equal(v4.settings.lyrics.offset, -650);
  assert.equal(v4.settings.visual.mode, "lyrics");
});
