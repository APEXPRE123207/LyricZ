import test from "node:test";
import assert from "node:assert/strict";
import {
  raster,
  reveal,
  pendingCover,
  initial,
  validateArt,
  grid,
  split,
  sourceId,
  motion,
  features,
} from "../src/app/artwork/model.ts";
import {
  decodeSettings,
  defaultSettings,
  encodeSettings,
  setModule,
} from "../src/app/settings.ts";
test("schema 7 migrates each previous artwork ID without reapplying legacy edge colors", () => {
  for (const style of [
    "Original",
    "Microdots",
    "Stitch",
    "Headliner",
    "Codestyle",
  ]) {
    const s = defaultSettings();
    s.visual.gradient.start = "#ffffff";
    s.lighting.color = "#312145";
    s.artwork = { style, scale: 73, radius: 0, opacity: 35 };
    const { settings } = decodeSettings(
      JSON.stringify({ version: 7, settings: s }),
    );
    assert.equal(settings.lighting.color, "#312145");
    assert.equal(settings.artwork.style, style);
    assert.equal(settings.artwork.scale, 73);
    assert.equal(settings.artwork.mode, "Ambient");
  }
});
test("style changes preserve bounded controls independently of module toggles", () => {
  const v = validateArt({
    fps: 100,
    quality: "fake",
    styles: {
      Microdots: { density: 500, size: -4, ink: "bad" },
      Mosaic: { density: 34 },
      Fake: {},
    },
  });
  assert.equal(v.fps, 30);
  assert.equal(v.quality, "Balanced");
  assert.equal(v.styles.Microdots.density, 100);
  assert.equal(v.styles.Microdots.size, 10);
  assert.equal(v.styles.Fake, undefined);
  const s = defaultSettings();
  s.artwork = v;
  s.artwork.style = "Mosaic";
  const off = setModule(s, "Artwork", false);
  assert.equal(off.enabled.Lyrics, true);
  const a = decodeSettings(encodeSettings(off)).settings.artwork;
  assert.equal(a.styles[a.style].density, 34);
  a.style = "Microdots";
  assert.equal(a.styles[a.style].size, 10);
});
test("grid reconstruction is deterministic, bounded and adapts to resolution", () => {
  assert.equal(grid("Microdots", initial, 1000), 130);
  assert.equal(grid("Microdots", initial, 100), 50);
  assert.ok(
    grid("Point Cloud", initial, 1080) >
      grid("Point Cloud", { ...initial, quality: "Low" }, 1080),
  );
  assert.ok(
    grid("Pixel Art", initial, 640) >
      grid(
        "Pixel Art",
        validateArt({ styles: { "Pixel Art": { size: 150 } } }),
        640,
      ),
  );
});
test("comparison has no gaps at either edge or odd viewport widths", () => {
  assert.deepEqual(split(465, 50), [233, 232]);
  assert.deepEqual(split(465, -5), [0, 465]);
  assert.deepEqual(split(465, 130), [465, 0]);
});
test("offline and missing sources select the procedural fixture", () => {
  assert.equal(sourceId(null, false), null);
  assert.equal(sourceId(24, true), null);
  assert.equal(sourceId(24, false), 24);
});
test("no animation lease while hidden, reduced, ambient or static", () => {
  const v = { ...initial, mode: "Music reactive" };
  assert.equal(motion(v, true, false, false).sync, true);
  assert.equal(motion(v, true, false, true).fps, 15);
  for (const args of [
    [v, false, false],
    [v, true, true],
    [initial, true, false],
    [{ ...v, mode: "Static" }, true, false],
  ])
    assert.equal(motion(...args, false).sync, false);
});
test("synthetic spectrum and confidence map to musical motion with a silent fallback", () => {
  const frame = {
    status: "active",
    rms: 0.02,
    loudness: 0.04,
    bands: [0.04, 0, 0.02, 0, 0.01],
    spectrum: Array(32).fill(0.03),
    strength: 0.75,
    bpm: 120,
    confidence: 0.8,
  };
  const a = features(initial, frame);
  assert.ok(a.every((x) => x > 0 && x <= 1));
  assert.equal(a[5], 2 / 3);
  assert.equal(features(initial, { ...frame, confidence: 0.1 })[5], 0);
  assert.equal(features({ ...initial, bass: 0 }, frame)[1], 0);
  assert.deepEqual(
    features(initial, { ...frame, silent: true }),
    Array(6).fill(0),
  );
});
test("rectangular fixture retains aspect and both divider orientations align inside letterboxing", () => {
  assert.deepEqual(raster(384, 192, 640), [640, 320]);
  assert.deepEqual(raster(192, 384, 1080), [540, 1080]);
  assert.equal(reveal(25, 640, 320, true), 0);
  assert.equal(reveal(25, 640, 320), 25);
  assert.equal(pendingCover("Loading artwork"), true);
  assert.equal(pendingCover("Artwork unavailable"), false);
});
