import assert from "node:assert/strict";
import test from "node:test";
import {
  coverPlacement,
  asset,
  defaults,
  resolve,
  identity,
  validateScene,
  fallback,
  shouldPlay,
  duration,
} from "../src/app/background/model.ts";
import {
  decodeSettings,
  defaultSettings,
  encodeSettings,
} from "../src/app/settings.ts";
const track = { title: "Dusk", artist: "Blue", album: "Sky" };
const entry = (scope, source) => ({
  scope,
  key: identity(scope, track),
  choice: { ...defaults.choice, source, video: "b".repeat(32) },
});
const profiles = [
  entry("Artist", "Solid colour"),
  entry("Album", "Album gradient"),
  entry("Track", "Local video"),
];
test("Automatic resolves overrides independently of insertion order", () => {
  const scene = validateScene({ profiles });
  assert.equal(resolve(scene, track).source, "Local video");
  assert.equal(
    resolve(scene, { ...track, title: "New" }).source,
    "Album gradient",
  );
  assert.equal(
    resolve(scene, { ...track, album: "Other", title: "New" }).source,
    "Solid colour",
  );
  assert.equal(resolve(scene, null).source, "Animated artwork");
  assert.equal(
    resolve({ ...scene, order: "Album · Artist · Track" }, track).source,
    "Album gradient",
  );
  assert.equal(
    identity("Track", track),
    identity("Track", { ...track, title: " DUSK " }),
  );
  assert.notEqual(
    identity("Album", track),
    identity("Album", { ...track, artist: "Red" }),
  );
});
test("provider lookup uses opaque references and falls back when missing", () => {
  const v = validateScene({ choice: { source: "Track video" }, profiles });
  assert.equal(asset(resolve(v, track)), "b".repeat(32));
  assert.equal(asset(resolve(v, null)), "");
  assert.equal(fallback(resolve(v, null)).source, "Animated artwork");
  assert.equal(asset(resolve(v, track, { resolve: () => undefined })), "");
});
test("unsafe paths, invalid settings and profile floods are bounded", () => {
  const v = validateScene({
    fps: 120,
    choice: {
      source: "Local image",
      image: "file:///private",
      color: "url(x)",
    },
    profiles: Array(400).fill(profiles[0]),
    zoom: 999,
    videoRate: NaN,
  });
  assert.equal(asset(v.choice), "");
  assert.equal(v.choice.color, defaults.choice.color);
  assert.equal(v.profiles.length, 300);
  assert.equal(v.zoom, 220);
  assert.equal(v.fps, 30);
  assert.equal(v.videoRate, 100);
});
test("schema 8 black migrates and current assignments persist independently of lighting", () => {
  const s = defaultSettings();
  delete s.scene;
  s.visual.background.source = "black";
  const migrated = decodeSettings(
    JSON.stringify({ version: 8, settings: s }),
  ).settings;
  assert.equal(migrated.scene.choice.source, "Solid colour");
  migrated.scene = validateScene({ profiles, enabled: false });
  const data = decodeSettings(encodeSettings(migrated)).settings;
  assert.deepEqual(data.scene, migrated.scene);
  assert.deepEqual(data.enabled, s.enabled);
});
test("video lifecycle and transitions honor motion, pause and visibility", () => {
  const v = { ...defaults, pause: true };
  assert.equal(shouldPlay(v, true, false, false), true);
  for (const args of [
    [false, false, false],
    [true, true, false],
    [true, false, true],
  ])
    assert.equal(shouldPlay(v, ...args), false);
  assert.equal(shouldPlay({ ...v, mode: "Static" }, true, false, false), false);
  assert.equal(duration(v, false), 800);
  assert.equal(duration(v, true), 0);
  assert.equal(duration({ ...v, transition: "Immediate" }, false), 0);
});
test("saved global default follows profile selection and can be removed", () => {
  const scene = validateScene({
    profiles,
    global: { source: "Local image", image: "c".repeat(32) },
  });
  assert.equal(resolve(scene, track).source, "Local video");
  assert.equal(resolve(scene, null).source, "Local image");
  assert.equal(
    resolve({ ...scene, global: null }, null).source,
    "Animated artwork",
  );
});

test("immersive scenes retain one album while honoring custom media and module opt-out", () => {
  for (const mode of ["lyrics", "artwork"]) {
    for (const source of [undefined, "Solid colour", "Album gradient"])
      assert.equal(coverPlacement(mode, source, true), "foreground");
    assert.equal(coverPlacement(mode, "Animated artwork", true), "scene");
    assert.equal(coverPlacement(mode, "Album artwork", false), "none");
    assert.equal(coverPlacement(mode, "Transparent", true), "none");
  }
  assert.equal(coverPlacement("lyrics", "Local video", true), "none");
  assert.equal(coverPlacement("artwork", "Local video", true), "foreground");
});
