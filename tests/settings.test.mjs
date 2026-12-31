import assert from "node:assert/strict";
import test from "node:test";
import { artworkStyles, lyricStyles } from "../src/app/catalogue.ts";
import {
  decodeSettings,
  defaultSettings,
  encodeSettings,
  schemaVersion,
  setModule,
  validateSettings,
} from "../src/app/settings.ts";

test("defaults are valid and independent snapshots", () => {
  const settings = defaultSettings();
  assert.deepEqual(validateSettings(settings), settings);
  settings.enabled.Lyrics = false;
  assert.equal(defaultSettings().enabled.Lyrics, true);
});

test("validation keeps valid preferences and repairs invalid fields", () => {
  const decoded = decodeSettings(
    JSON.stringify({
      version: schemaVersion,
      settings: {
        theme: "Light",
        scale: 999,
        accent: "red",
        lyrics: { style: "Silk", offset: -150, opacity: 0 },
        enabled: { Lyrics: false, Lighting: "yes" },
      },
    }),
  );
  assert.equal(decoded.settings.theme, "Light");
  assert.equal(decoded.settings.lyrics.style, "Silk");
  assert.equal(decoded.settings.lyrics.offset, -150);
  assert.equal(decoded.settings.lyrics.opacity, 100);
  assert.equal(decoded.settings.scale, 100);
  assert.equal(decoded.settings.accent, defaultSettings().accent);
  assert.deepEqual(decoded.settings.enabled, {
    Lyrics: false,
    Lighting: false,
    Artwork: true,
  });
  assert.match(decoded.notice, /Recovered/);
});

test("corrupt, missing, and unsupported documents recover safely", () => {
  for (const raw of [
    null,
    "{",
    "null",
    '{"version":0,"settings":{}}',
    '{"version":1,"settings":[]}',
  ]) {
    assert.deepEqual(decodeSettings(raw).settings, defaultSettings());
    assert.equal(decodeSettings(raw).writable, true);
  }
  assert.equal(
    decodeSettings(JSON.stringify({ version: schemaVersion + 1 })).writable,
    false,
  );
});

test("current schema round-trips preferences", () => {
  const settings = { ...defaultSettings(), theme: "System" };
  const encoded = encodeSettings(settings);
  assert.equal(JSON.parse(encoded).version, schemaVersion);
  assert.deepEqual(decodeSettings(encoded).settings, settings);
  assert.equal(decodeSettings(encoded).notice, "Loaded local preferences");
});

test("old empty lyrics setup migrates once and an opt-out stays off", () => {
  const old = defaultSettings();
  old.lyricsOnline = { enabled: false, contact: "" };
  const migrate = () =>
    decodeSettings(JSON.stringify({ version: 10, settings: old })).settings;
  const settings = migrate();
  assert.deepEqual(settings.lyricsOnline, {
    enabled: true,
    contact: "https://github.com/APEXPRE123207/LyricZ",
  });
  settings.lyricsOnline.enabled = false;
  assert.equal(
    decodeSettings(encodeSettings(settings)).settings.lyricsOnline.enabled,
    false,
  );
  old.lyricsOnline.contact = "https://example.com/project";
  assert.deepEqual(migrate().lyricsOnline, old.lyricsOnline);
});

test("module toggles preserve all other preferences", () => {
  const initial = defaultSettings();
  const changed = setModule(
    setModule(initial, "Lighting", true),
    "Artwork",
    false,
  );
  assert.deepEqual(changed.enabled, {
    Lyrics: true,
    Lighting: true,
    Artwork: false,
  });
  assert.deepEqual(initial.enabled, {
    Lyrics: true,
    Lighting: false,
    Artwork: true,
  });
  assert.deepEqual(changed.lyrics, initial.lyrics);
});

test("lyrics catalogue registers 19 unique styles", () => {
  assert.equal(lyricStyles.length, 19);
  assert.equal(new Set(lyricStyles).size, 19);
});

test("artwork catalogue registers ten unique styles", () => {
  assert.deepEqual(artworkStyles, [
    "Original",
    "Microdots",
    "Codestyle",
    "Headliner",
    "Stitch",
    "Pixel Art",
    "Halftone",
    "Point Cloud",
    "Liquid",
    "Mosaic",
  ]);
});

test("migrates Phase 1 settings and preserves independent media preferences", () => {
  const original = { ...defaultSettings(), theme: "Light" };
  const migrated = decodeSettings(
    JSON.stringify({ version: 1, settings: original }),
  );
  assert.equal(migrated.settings.theme, "Light");
  assert.match(migrated.notice, /Migrated/);
  const settings = {
    ...migrated.settings,
    players: {
      preferred: "Spotify.exe",
      whitelist: ["Spotify.exe", "Spotify.exe", "", 12],
    },
  };
  const validated = validateSettings(settings);
  assert.deepEqual(validated.players, {
    preferred: "Spotify.exe",
    whitelist: ["Spotify.exe"],
  });
  assert.equal(
    decodeSettings(encodeSettings(validated)).notice,
    "Loaded local preferences",
  );
});

test("style controls survive switches, clamp invalid values and ignore unknown styles", () => {
  const settings = validateSettings({
    lyrics: {
      style: "Silk",
      amounts: { Ship: 500, Silk: 1, Wall: "bad", Other: 33 },
    },
  });
  assert.deepEqual(settings.lyrics.amounts, { Ship: 100, Silk: 10 });
  settings.lyrics.style = "Ship";
  assert.deepEqual(
    decodeSettings(encodeSettings(settings)).settings.lyrics.amounts,
    settings.lyrics.amounts,
  );
  assert.deepEqual(
    validateSettings({ lyrics: { style: "Wall" } }).lyrics.amounts,
    {},
  );
});
