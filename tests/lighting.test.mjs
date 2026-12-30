import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaults,
  normalizeLight,
  palette,
  behavior,
  smooth,
  response,
  mix,
  schedule,
} from "../src/app/lighting/model.ts";
import {
  defaultSettings,
  encodeSettings,
  decodeSettings,
  setModule,
} from "../src/app/settings.ts";
import { lightingEffects } from "../src/app/catalogue.ts";

test("lighting catalogue and legacy identifiers survive migration", () => {
  assert.equal(new Set(lightingEffects).size, 8);
  for (const [effect, name] of Object.entries({
    "Screen edge": "Ambient Glow",
    "Orbit ring": "Orbit",
    "Border glow": "Ambient Glow",
    "Ambient wave": "Fluid Wave",
    Equalizer: "Spectrum Edge",
  })) {
    const previous = defaultSettings();
    previous.lighting = {
      effect,
      mode: "Gradient",
      color: "#123456",
      thickness: 24,
    };
    const next = decodeSettings(
      JSON.stringify({ version: 6, settings: previous }),
    ).settings;
    assert.equal(next.lighting.effect, name);
    assert.equal(next.lighting.color, "#123456");
    assert.equal(next.lighting.count, 2);
    assert.equal(next.lighting.thickness, 4);
  }
});
test("bounded lighting settings, independent displays and module switches", () => {
  const prefs = defaultSettings();
  prefs.lighting = normalizeLight({
    fps: 1000,
    brightness: 999,
    opacity: -1,
    color: "invalid",
    attack: NaN,
    quality: "High",
  });
  assert.equal(prefs.lighting.fps, 30);
  assert.equal(prefs.lighting.brightness, 100);
  assert.equal(prefs.lighting.opacity, 0);
  assert.equal(prefs.lighting.color, defaults.color);
  assert.equal(prefs.lighting.attack, defaults.attack);
  prefs.visual.lightingMonitor = "second";
  prefs.visual.gradient.edges = [true, false, true, false];
  const next = decodeSettings(
    encodeSettings(setModule(prefs, "Lighting", true)),
  ).settings;
  assert.deepEqual(next.visual, prefs.visual);
  assert.deepEqual(next.lighting, prefs.lighting);
  assert.equal(next.enabled.Lyrics, prefs.enabled.Lyrics);
  assert.equal(next.enabled.Artwork, prefs.enabled.Artwork);
});
test("palette interpolation, album floor and individual colour levels", () => {
  const v = { ...defaults, mode: "Gradient", primary: 0 };
  const start = palette(v);
  assert.deepEqual(start.slice(0, 3), [0, 0, 0]);
  const end = palette(defaults, ["#000000", "#112211", "#ffffff"]);
  assert.ok(end[0] > 0.1);
  assert.equal(mix(0, 1, 0.5), 0.5);
  assert.equal(mix(0, 1, 2), 1);
  assert.deepEqual(
    start.map((x, i) => mix(x, end[i], 0)),
    start,
  );
  assert.ok(end.every((x) => x >= 0 && x <= 1));
});
test("bass, spectrum, tempo and envelope response", () => {
  const a = {
    status: "active",
    loudness: 0.12,
    rms: 0.16,
    bands: [0.4, 0, 0, 0, 0],
    strength: 0.7,
    confidence: 0.8,
    bpm: 120,
    spectrum: [1, ...Array(31).fill(0)],
  };
  const result = response(defaults, a);
  assert.ok(result[1] > 0 && result[2] === 0 && result[4] > 0 && result[5] > 0);
  assert.ok(result[6] > 0 && result[7] === 0);
  assert.equal(response({ ...defaults, bass: 0 }, a)[1], 0);
  assert.ok(smooth(0, 1, 50, defaults) > 1 - smooth(1, 0, 50, defaults));
  assert.ok(
    response(defaults, { status: "disconnected" }).every((x) => x === 0),
  );
});
test("quiet, paused and missing transport policies and render lifecycle", () => {
  const v = {
    ...defaults,
    motion: "Music Sync",
    paused: "Hold",
    silent: "Off",
    missing: "Dim",
    fps: 60,
  };
  assert.equal(behavior(v, "playing", true), "Off");
  assert.equal(behavior(v, "paused", false), "Hold");
  assert.equal(behavior(v, "missing", false), "Dim");
  assert.equal(behavior(v, "playing", false), "Continue");
  assert.deepEqual(schedule(false, v, false, false), {
    sync: false,
    animate: false,
    fps: 60,
  });
  assert.equal(schedule(true, v, true, false).fps, 12);
  assert.equal(schedule(true, v, false, true).animate, false);
  assert.equal(
    schedule(true, { ...v, motion: "Ambient" }, false, false).sync,
    false,
  );
  assert.deepEqual(schedule(true, { ...v, motion: "Static" }, false, false), {
    sync: false,
    animate: false,
    fps: 60,
  });
});
