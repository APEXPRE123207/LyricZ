import assert from "node:assert/strict";
import test from "node:test";
import {
  decodeSettings,
  defaultSettings,
  encodeSettings,
} from "../src/app/settings.ts";
import {
  defaultGeometry,
  defaultVisual,
  validateVisual,
} from "../src/app/visualSettings.ts";

test("Phase 2 settings migrate without changing player or module choices", () => {
  const legacy = defaultSettings();
  delete legacy.visual;
  legacy.players = { preferred: "Test Player", whitelist: ["Test Player"] };
  legacy.enabled.Lighting = true;
  const result = decodeSettings(
    JSON.stringify({ version: 2, settings: legacy }),
  );
  assert.deepEqual(result.settings.players, legacy.players);
  assert.deepEqual(result.settings.enabled, legacy.enabled);
  assert.deepEqual(result.settings.visual, defaultVisual());
  assert.match(result.notice, /Migrated/);
});

test("invalid overlays and background values recover independently", () => {
  const result = validateVisual({
    mode: "lyrics",
    fullscreen: true,
    lyricsMonitor: "",
    lyricsOpacity: 128,
    lyricsGeometry: { x: -5, y: 55, width: 0, height: 302 },
    background: {
      source: "trackVideo",
      fit: "fill",
      saturation: 225,
      blur: 12,
    },
  });
  assert.equal(result.mode, "lyrics");
  assert.equal(result.fullscreen, true);
  assert.equal(result.lyricsMonitor, null);
  assert.equal(result.lyricsOpacity, 95);
  assert.deepEqual(result.lyricsGeometry, {
    ...defaultGeometry(),
    y: 55,
    height: 302,
  });
  assert.deepEqual(result.background, {
    ...defaultVisual().background,
    fit: "fill",
    blur: 12,
  });
});

test("gradient rejects non-colors and validates each edge separately", () => {
  const result = validateVisual({
    gradient: {
      edges: [true, false, "yes", false],
      thickness: 99,
      intensity: 25,
      glow: -1,
      start: "url(evil)",
      end: "#ABCDEF",
    },
  });
  assert.deepEqual(result.gradient, {
    ...defaultVisual().gradient,
    edges: [true, false, true, false],
    intensity: 25,
    end: "#abcdef",
  });
});

test("saved display assignments and independent ambient choices round-trip", () => {
  const original = defaultSettings();
  original.visual.presentationMonitor = "primary";
  original.visual.lyricsMonitor = "left";
  original.visual.lightingMonitor = "right";
  original.visual.ambientLyrics = false;
  original.visual.ambientLighting = true;
  const parsed = decodeSettings(encodeSettings(original));
  assert.deepEqual(parsed.settings, original);
  assert.equal(parsed.notice, "Loaded local preferences");
});
