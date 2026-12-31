import test from "node:test";
import assert from "node:assert/strict";
import {
  preferences,
  playbackActions,
  cycle,
} from "../src/app/desktop/preferences.ts";
import {
  starters,
  applyPreset,
  capture,
  portable,
  parsePreset,
  importConfig,
  effective,
} from "../src/app/desktop/presets.ts";
import {
  defaultSettings,
  decodeSettings,
  encodeSettings,
} from "../src/app/settings.ts";
test("shortcut defaults are distinct and assignments reject unmodified keys", () => {
  const { keys } = preferences(null);
  assert.equal(new Set(Object.values(keys)).size, 11);
  const d = preferences({
    keys: { hide: "", open: "Space", lighting: "Ctrl+Shift+F10" },
  });
  assert.equal(d.keys.hide, "");
  assert.equal(d.keys.open, keys.open);
  assert.equal(d.keys.lighting, "Ctrl+Shift+F10");
});
test("favourites preserve ordering, filter unknown styles and wrap", () => {
  const d = preferences({
    favourites: [["Ship", "Wall", "bad", "Ship"], ["Aurora"], ["Microdots"]],
  });
  assert.deepEqual(d.favourites, [["Ship", "Wall"], ["Aurora"], ["Microdots"]]);
  assert.equal(cycle(d.favourites[0], "Wall"), "Ship");
});
test("schema 9 migrates without startup or awake requests", () => {
  const old = defaultSettings();
  delete old.desktop;
  const { settings: s } = decodeSettings(
    JSON.stringify({ settings: old, version: 9 }),
  );
  assert.equal(s.desktop.restorePresentation, false);
  assert.equal(s.desktop.allowFullscreen, false);
  assert.equal(s.desktop.awake, false);
  assert.equal(s.desktop.startHidden, false);
  assert.deepEqual(decodeSettings(encodeSettings(s)).settings, s);
});
test("presets preserve unrelated settings and assignments", () => {
  const s = defaultSettings();
  s.theme = "Light";
  s.scene.profiles = [{ scope: "Track", key: "name", choice: s.scene.choice }];
  const presets = starters();
  assert.equal(presets.length, 8);
  const next = applyPreset(s, presets[3]);
  assert.equal(next.lyrics.style, "Constellation");
  assert.equal(next.lighting.effect, "Aurora");
  assert.equal(next.theme, "Light");
  assert.deepEqual(next.scene.profiles, s.scene.profiles);
  assert.equal(s.lyrics.style, "Ship");
});
test("portable presets exclude private references and device identifiers", () => {
  const s = defaultSettings();
  s.audio.device = "private";
  s.scene.choice.source = "Local video";
  s.scene.choice.video = "b".repeat(32);
  s.visual.lightingMonitor = "private";
  s.lyrics.frequency = "high";
  const p = capture("Sample", s),
    raw = JSON.stringify(portable(p));
  assert.ok(!raw.includes("private") && !raw.includes("b".repeat(32)));
  assert.equal(
    parsePreset(JSON.parse(raw), true).look.lyrics.frequency,
    "high",
  );
  assert.equal(p.look.scene.choice.source, "Local video");
  assert.throws(() => parsePreset({}));
});
test("invalid imports are rejected and consent is local", () => {
  const s = defaultSettings();
  s.lyricsOnline.enabled = false;
  const remote = defaultSettings();
  remote.audio.enabled = true;
  remote.lyricsOnline.enabled = true;
  remote.desktop.awake = true;
  const result = importConfig(encodeSettings(remote), s);
  assert.equal(result.audio.enabled, false);
  assert.equal(result.lyricsOnline.enabled, false);
  assert.equal(result.desktop.awake, false);
  for (const bad of ["{", "{}", '{"settings":{},"version":999}'])
    assert.throws(() => importConfig(bad, s));
});
test("playback rules never start immersive mode and emergency overrides playback", () => {
  const d = preferences({
    showLyrics: true,
    showLighting: true,
    resume: true,
    stop: true,
    missing: "Hide visuals",
    timeout: 900,
  });
  assert.equal(d.timeout, 120);
  assert.deepEqual(playbackActions(d, true, false, false, [false, false]), [
    "showLyrics",
    "showLighting",
  ]);
  assert.deepEqual(playbackActions(d, true, false, true, [true, true]), []);
  assert.deepEqual(playbackActions(d, false, true, false, [true, true]), [
    "hideAll",
  ]);
});
test("battery and pause overrides are transient and preserve timing", () => {
  const s = defaultSettings();
  s.desktop.power = "Performance";
  s.desktop.battery = true;
  s.desktop.pause = true;
  assert.equal(effective(s, false, false).lighting.fps, 60);
  const low = effective(s, true, true);
  assert.equal(low.audio.rate, 15);
  assert.equal(low.artwork.quality, "Low");
  assert.ok(low.scene.reduced);
  assert.equal(low.lyrics.offset, s.lyrics.offset);
  assert.equal(s.audio.rate, 30);
});
test("minimal player bounds and pinning persist with independent controls", () => {
  const s = defaultSettings();
  s.visual.mini = { x: 145, y: 180, width: 420, height: 380 };
  s.visual.pinned = true;
  s.desktop.seek = false;
  const copy = decodeSettings(encodeSettings(s)).settings;
  assert.deepEqual(copy.visual.mini, s.visual.mini);
  assert.equal(copy.visual.pinned, true);
  assert.equal(copy.desktop.seek, false);
});

import { nextDeadline } from "../src/app/lighting/model.ts";
test("late callbacks do not accumulate drift or replay suspended frames", () => {
  assert.equal(nextDeadline(107, 100, 33), 133);
  assert.equal(nextDeadline(1000, 133, 33), 1033);
  assert.equal(nextDeadline(2, 0, 33), 35);
});
test("all starter looks survive validation with distinct typography", () => {
  const looks = starters();
  assert.equal(new Set(looks.map((x) => x.look.lyrics.weight)).size, 8);
  for (const look of looks) {
    const s = applyPreset(defaultSettings(), look);
    const copy = decodeSettings(encodeSettings(s));
    assert.equal(copy.settings.lyrics.size, look.look.lyrics.size);
  }
});

import { readingShade } from "../src/app/background/model.ts";
test("reading shade adapts to luminance, dimming and source detail", () => {
  assert.equal(readingShade(["#000000"], 0, 100, false), 0);
  assert.ok(
    readingShade(["#ffffff"], 0, 100, false) >
      readingShade(["#ffffff"], 60, 100, false),
  );
  assert.ok(readingShade(["invalid"], 0, 100, true) > 0);
  assert.ok(readingShade(["#ffffff"], 0, 200, true) <= 0.58);
});
