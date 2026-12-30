import test from "node:test";
import assert from "node:assert/strict";
import {
  fixture,
  duration,
  label,
  symbols,
} from "../src/app/lyrics-renderer/fixture.ts";
import { normalizeStage } from "../src/app/lyrics-renderer/options.ts";
import { productionStyles } from "../src/app/lyrics-renderer/registry.ts";
import { lyricsIndex } from "../src/app/lyricTiming.ts";
import { sampleFrame } from "../src/app/lyrics-renderer/timeline.ts";
import { segmentLine } from "../src/app/lyrics-renderer/segments.ts";
test("demo seeks reconstruct identical word phases and line/untimed fallback has no invented word", () => {
  for (const mode of ["word", "line", "none"]) {
    const doc = fixture(mode),
      index = lyricsIndex(doc);
    const sample = (positionMs, playback = "paused", now = 0) =>
      sampleFrame(
        index,
        {
          clock: { valid: true, durationMs: duration, rate: 1, positionMs },
          receivedAt: 0,
          playback,
        },
        { global: 0, file: 0, track: 0 },
        now,
      );
    const a = sample(5520);
    assert.equal(a.cue.word, mode === "word" ? 2 : -1);
    assert.equal(a.cue.line, mode === "none" ? -1 : 1);
    assert.deepEqual(sample(5520, "paused", 9000), a);
    assert.deepEqual(sample(4800, "playing", 720).cue, a.cue);
    assert.equal(sample(17000).cue.line, mode === "none" ? -1 : 4);
    assert.deepEqual(sample(5520), a);
  }
});
test("demo annotations increase by frequency without changing Unicode, ids or timing", () => {
  const doc = fixture(),
    original = JSON.stringify(doc);
  const counts = ["off", "low", "medium", "high"].map((f) => {
    const a = symbols(doc, f);
    for (const line of doc.lines) {
      const parts = segmentLine(line, a);
      assert.equal(parts.map((s) => s.text).join(""), line.text);
      assert.equal(
        parts.filter((s) => s.emoji).length,
        a.filter((s) => s.lineId === line.id).length,
      );
    }
    return a.length;
  });
  assert.deepEqual(counts, [0, 3, 6, 8]);
  assert.equal(JSON.stringify(doc), original);
});
test("public labels are unique and scene backends are routed explicitly", () => {
  assert.equal(
    new Set(productionStyles.map((s) => label(s.displayName))).size,
    19,
  );
  assert.deepEqual(
    productionStyles.filter((s) => s.backend === "webgl").map((s) => s.id),
    ["record", "magnetic-rose"],
  );
  assert.deepEqual(
    productionStyles.filter((s) => s.backend === "canvas").map((s) => s.id),
    ["branches", "web", "constellation", "native-design-map"],
  );
  assert.equal(label("Native Design"), "Conversation");
});
test("invalid stage preferences cannot inject CSS, enable the fixture or place lyrics off-screen", () => {
  assert.deepEqual(
    normalizeStage({
      vertical: Infinity,
      offline: "true",
      active: "url(x)",
      rate: "240",
    }),
    normalizeStage(),
  );
  assert.equal(normalizeStage({ vertical: -70 }).vertical, -12);
  assert.equal(normalizeStage({ rate: "20 FPS" }).rate, "20 FPS");
});

import { stageLayout } from "../src/app/lyrics-renderer/scene.ts";
test("layout adapts to density, grapheme clusters and long lines", () => {
  const fit = (text) =>
    stageLayout({ width: 1440, height: 900 }, text, 32, false).font;
  assert.ok(fit("One short line") > 80);
  assert.ok(
    fit("One short line") > fit("A much longer line wraps through the room"),
  );
  assert.equal(fit("e\u0301".repeat(24)), fit("é".repeat(24)));
  assert.ok(fit("夜".repeat(19)) < fit("x".repeat(19)));
  assert.ok(
    Number.isFinite(stageLayout({ width: 0, height: NaN }, "", 32, true).font),
  );
});
