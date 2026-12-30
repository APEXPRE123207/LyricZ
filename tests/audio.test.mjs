import { test } from "node:test";
import assert from "node:assert/strict";
import {
  defaultSettings,
  decodeSettings,
  encodeSettings,
  validateSettings,
} from "../src/app/settings.ts";
import { audioDefaults, validFrame } from "../src/app/audio.ts";
test("legacy preferences migrate with capture disabled", () => {
  const previous = defaultSettings();
  delete previous.audio;
  const { settings } = decodeSettings(
    JSON.stringify({ version: 5, settings: previous }),
  );
  assert.deepEqual(settings.audio, audioDefaults);
  settings.audio = {
    ...audioDefaults,
    enabled: true,
    resolution: 64,
    device: "speakers",
    rate: 60,
  };
  assert.deepEqual(
    decodeSettings(encodeSettings(settings)).settings.audio,
    settings.audio,
  );
});
test("unsafe or malformed source choices fail closed and rates are bounded", () => {
  for (const mode of ["unknown", null, 42]) {
    const { audio } = validateSettings({
      audio: {
        enabled: true,
        mode,
        rate: 999,
        device: "",
        resolution: 20,
        attack: 0,
        release: Infinity,
      },
    });
    assert.deepEqual(audio, audioDefaults);
  }
});
test("audio contract bounds spectrum and rejects invalid values", () => {
  const frame = {
    status: "active",
    bands: [0, 0, 0, 0, 0],
    spectrum: Array(32).fill(0),
    timestampMs: 1,
    peak: 0,
    loudness: 0,
    rms: 0,
    peakHold: 0,
    beatId: 0,
    strength: 0,
    confidence: 0,
    updatesHz: 5,
    analysisMs: 0,
    packetMs: 10,
    bpm: null,
  };
  assert.ok(validFrame(frame));
  assert.ok(validFrame({ ...frame, spectrum: Array(64).fill(0) }));
  assert.ok(!validFrame({ ...frame, bands: [0] }));
  assert.ok(!validFrame({ ...frame, spectrum: Array(65).fill(0) }));
  assert.ok(!validFrame({ ...frame, rms: NaN }));
});
