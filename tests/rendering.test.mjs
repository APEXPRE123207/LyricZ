import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeSettings,
  defaultSettings,
  encodeSettings,
} from "../src/app/settings.ts";
import { lyricGroups } from "../src/app/catalogue.ts";
import { lyricsIndex } from "../src/app/lyricTiming.ts";
import {
  wordArrival,
  interpolate,
  interpolateMotion,
  lineMotion,
  runAnimation,
  stagger,
  transitionProgress,
} from "../src/app/lyrics-renderer/animation.ts";
import {
  productionStyles,
  referenceStyle,
  styleRegistry,
} from "../src/app/lyrics-renderer/registry.ts";
import {
  graphemes,
  segmentLine,
  groupAnnotations,
} from "../src/app/lyrics-renderer/segments.ts";
import { sampleFrame } from "../src/app/lyrics-renderer/timeline.ts";

test("the registry preserves all 19 registered production styles and a separate reference renderer", () => {
  assert.equal(productionStyles.length, 19);
  assert.equal(new Set(styleRegistry.map((style) => style.id)).size, 20);
  for (const [category, values] of Object.entries(lyricGroups)) {
    assert.deepEqual(
      productionStyles
        .filter((style) => style.category === category)
        .map((style) => style.displayName),
      values,
    );
  }
  assert.equal(referenceStyle.emoji, "inline");
  assert.equal(referenceStyle.wordTiming, "authentic");
  assert.ok(
    productionStyles.every(
      (style) =>
        style.status === "available" &&
        ["dom", "canvas", "webgl"].includes(style.backend) &&
        style.wordTiming === "authentic" &&
        style.emoji === "inline" &&
        style.reducedMotion === "static",
    ),
  );
});

test("animation interpolation, stagger, and reduced-motion track transitions are deterministic", () => {
  assert.equal(interpolate(10, 30, -1), 10);
  assert.equal(interpolate(10, 30, 2), 30);
  assert.equal(stagger(0.25, 2, 0.2), 0);
  const start = { opacity: 0, x: 0, y: 20, scale: 0.8, rotation: -4 };
  const end = { opacity: 1, x: 5, y: 0, scale: 1, rotation: 0 };
  assert.equal(interpolateMotion(start, end, 1).rotation, 0);
  assert.equal(interpolateMotion(start, end, 0).scale, 0.8);
  assert.ok(lineMotion(0.5).enter.y < lineMotion(0).enter.y);
  assert.equal(transitionProgress(1000, 1000, 100, true), 1);
  assert.ok(
    transitionProgress(1130, 1000, 200, false) >
      transitionProgress(1130, 1000, 100, false),
  );
});

test("cancels a pending animation without leaving more callbacks behind", () => {
  const requested = new Map();
  let frames = 0;
  let id = 0;
  const stop = runAnimation(
    () => {
      frames += 1;
      return true;
    },
    {
      now: () => 0,
      request: (callback) => {
        requested.set(++id, callback);
        return id;
      },
      cancel: (id) => requested.delete(id),
    },
  );
  assert.equal(frames, 1);
  assert.equal(requested.size, 1);
  stop();
  assert.equal(requested.size, 0);
});

test("playback-relative line and word progress freezes on pause and follows a seek", () => {
  const row = {
    id: 0,
    startMs: 1000,
    endMs: 3000,
    text: "Rain",
    gap: false,
    tokens: [{ id: 0, startMs: 1200, endMs: 2200, text: "Rain" }],
  };
  const lyrics = {
    lines: [
      row,
      {
        id: 1,
        startMs: 4000,
        endMs: null,
        text: "Untimed token",
        tokens: [],
        gap: false,
      },
    ],
  };
  const indexed = lyricsIndex(lyrics);
  const offsets = { file: 0, global: 0, track: 0 };
  const anchor = {
    clock: { valid: true, positionMs: 1500, durationMs: 5000, rate: 1 },
    playback: "paused",
    receivedAt: 300,
  };
  const paused = sampleFrame(indexed, anchor, offsets, 1800);
  assert.equal(paused.position, 1500);
  assert.equal(paused.lineProgress, 0.25);
  assert.equal(paused.wordProgress, 0.3);
  assert.equal(paused.untilBoundary, Infinity);
  assert.equal(
    sampleFrame(indexed, { ...anchor, playback: "playing" }, offsets, 800)
      .wordProgress,
    0.8,
  );
  const sought = sampleFrame(
    indexed,
    { ...anchor, clock: { ...anchor.clock, positionMs: 4300 } },
    offsets,
    900,
  );
  assert.equal(sought.cue.line, 1);
  assert.equal(sought.wordProgress, null);
});

test("segments mixed script, combining marks and emoji sequences without splitting a grapheme", () => {
  const text = "e\u0301👩🏽‍🚀海🇺🇳אב";
  assert.deepEqual(
    graphemes(text).map((part) => part.text),
    ["e\u0301", "👩🏽‍🚀", "海", "🇺🇳", "א", "ב"],
  );
  const line = {
    id: 9,
    text,
    tokens: [{ id: 10, text }],
    startMs: 600,
    endMs: null,
    gap: false,
  };
  const tag = {
    kind: "emoji",
    id: "9:0:2",
    value: "❤️",
    label: "red heart",
    lineId: 9,
    firstToken: 10,
    lastToken: 10,
    afterUtf16: 2,
  };
  const pieces = segmentLine(line, [tag]);
  assert.equal(pieces[0].text, "e\u0301");
  assert.equal(pieces[0].emoji.id, tag.id);
  assert.equal(pieces.map((part) => part.text).join(""), text);
  assert.equal(pieces[0].key, segmentLine(line, [tag])[0].key);
  assert.equal(line.startMs, 600);
});

test("off, missing, and invalid annotations leave text intact", () => {
  const line = { id: 1, text: "Rain 🌧️", tokens: [{ id: 0, text: "Rain 🌧️" }] };
  const tag = {
    kind: "emoji",
    id: "one",
    value: "🌧️",
    lineId: 1,
    firstToken: 0,
    lastToken: 0,
    afterUtf16: 6,
  };
  assert.equal(segmentLine(line)[0].text, line.text);
  for (const invalid of [
    tag,
    { ...tag, afterUtf16: 4, value: "bad" },
    { ...tag, afterUtf16: 4, lastToken: -1 },
  ]) {
    const layout = segmentLine(line, [invalid]);
    assert.equal(layout.map((part) => part.text).join(""), line.text);
    assert.ok(!layout.some((part) => part.emoji));
  }
  assert.equal(
    groupAnnotations([null, {}, { ...tag, afterUtf16: 4 }]).get(1).length,
    1,
  );
});

test("schema 4 keeps typography and defaults emoji insertion to Off", () => {
  const saved = defaultSettings();
  for (const key of [
    "frequency",
    "weight",
    "letterSpacing",
    "lineSpacing",
    "alignment",
    "colorMode",
    "inactiveColor",
  ])
    delete saved.lyrics[key];
  saved.lyrics.size = 50;
  saved.lyrics.font = "Georgia";
  saved.lyrics.color = "#ff7020";
  const migrated = decodeSettings(
    JSON.stringify({ version: 4, settings: saved }),
  );
  assert.match(migrated.notice, /Migrated/);
  assert.equal(migrated.settings.lyrics.frequency, "off");
  assert.equal(migrated.settings.lyrics.size, 50);
  assert.equal(migrated.settings.lyrics.colorMode, "custom");
  migrated.settings.lyrics.frequency = "high";
  migrated.settings.motion = "Reduced";
  assert.equal(
    decodeSettings(encodeSettings(migrated.settings)).settings.lyrics.frequency,
    "high",
  );
  assert.equal(
    decodeSettings(encodeSettings(migrated.settings)).settings.motion,
    "Reduced",
  );
});
import { points, density } from "../src/app/lyrics-renderer/scene.ts";
test("scene nodes repeat on seek and stay outside the reading lane", () => {
  assert.deepEqual(points(50, 3), points(50, 3));
  assert.notDeepEqual(points(50, 3), points(50, 4));
  for (const n of [0, NaN, Infinity, 80, 9999]) {
    const nodes = points(n, 8);
    assert.ok(nodes.length <= 32 && nodes.length >= 5);
    assert.ok(
      nodes.every((p) => p.x >= 0 && p.x < 600 && (p.y < 60 || p.y > 140)),
    );
  }
});

test("small and invalid floating viewports preserve space for the current line", () => {
  for (const width of [0, -1, NaN, Infinity, 250])
    assert.equal(density(true, { width, height: 200 }), "compact");
  assert.equal(density(true, { width: 500, height: 180 }), "normal");
});

test("word entrances follow real timestamps, rewind, and bound line-only staggering", () => {
  const arrival = (t) => wordArrival(t, 1000, 1600, 1, 2, 100, false);
  assert.equal(arrival(1599), 0);
  assert.ok(arrival(1700) > 0 && arrival(1700) < 1);
  assert.equal(arrival(1820), 1);
  assert.equal(arrival(1200), 0);
  assert.equal(wordArrival(1640, 1000, null, 39, 40, 100, false), 1);
  assert.equal(wordArrival(1000, 1000, 1700, 1, 2, 100, true), 1);
});
