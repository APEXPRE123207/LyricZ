import test from "node:test";
import assert from "node:assert/strict";
import {
  lyricRows,
  roomRows,
  cubeTurns,
  butterReveal,
  posterRows,
  reelDrop,
  bend,
  focusAt,
  lensCenter,
  songWords,
} from "../src/app/lyrics-renderer/kinetic.ts";
import { wordFrequency } from "../src/app/lyricAppearance.ts";
import { fixture } from "../src/app/lyrics-renderer/fixture.ts";

test("word stacks follow real cues and reverse seeks across lines", () => {
  const { words, starts, ends } = songWords(fixture(), new Map());
  assert.equal(starts.get(1), 4);
  assert.equal(ends.get(1), 8);
  for (const t of [0, 4300, 8300, 4000, 3999])
    assert.equal(focusAt(words, t), Math.floor(t / 1000));
  assert.equal(lensCenter(words, 4, 4400, 100, false), 4);
  assert.equal(lensCenter(words, 4, 4000, 100, false), 3.5);
  assert.equal(lensCenter(words, 4, 4000, 100, true), 4);
});
test("line-only timing, upper and lower curves, and straight focus", () => {
  const { words } = songWords(fixture("line"), new Map());
  assert.equal(words[3].end, 4000);
  assert.equal(words[4].start, 4000);
  assert.ok(bend(-2, 1, 1).y > bend(-2, 0, 1).y);
  assert.ok(bend(2, 1, 1).y < bend(2, 0, 1).y);
  assert.ok(bend(0, 1, 1).angle === 0);
});
test("matched icons follow style preferences independently", () => {
  for (const style of ["Visual", "Fisheye Visual", "Butter", "Slot Machine"]) {
    assert.equal(
      wordFrequency({ style, styleIcons: true, frequency: "low" }),
      "every",
    );
    assert.equal(
      wordFrequency({ style, styleIcons: false, frequency: "high" }),
      "off",
    );
  }
  assert.equal(
    wordFrequency({ style: "Ship", styleIcons: true, frequency: "low" }),
    "low",
  );
});

test("poster preserves every word and line across long and empty rows", () => {
  const { words } = songWords(fixture(), new Map());
  const rows = posterRows(
    words,
    new Map([
      [1, 7],
      [2, 7],
      [3, words.length],
    ]),
  );
  assert.deepEqual(
    rows.flatMap((row) => row.items),
    words,
  );
  assert.deepEqual(
    rows.map((row) => row.items.length),
    [4, 3, 6, 5, 5],
  );
  assert.equal(rows[2].index, 7);
});
test("reels cascade by column and glyph then settle together", () => {
  assert.ok(reelDrop(50, 300, 0, 0, 4).alpha > 0);
  assert.equal(reelDrop(50, 300, 0, 3, 4).alpha, 0);
  assert.equal(reelDrop(50, 300, 1, 0, 4).alpha, 0);
  assert.deepEqual(reelDrop(600, 300, 2, 0, 1), { offset: 0, alpha: 1 });
});

test("stacks keep whole lines and Butter waits for each individual onset", () => {
  const { words, ends } = songWords(fixture(), new Map());
  const rows = lyricRows(words, ends);
  assert.deepEqual(
    rows.slice(0, 3).map((r) => r.items.map((w) => w.text).join(" ")),
    fixture()
      .lines.slice(0, 3)
      .map((l) => l.text),
  );
  assert.deepEqual(
    rows[1].items.map((w) => butterReveal(w, 5600, 100)),
    [1, 1, 0, 0],
  );
});
test("cube has six populated walls at both ends and repeatable quarter turns", () => {
  const { words, ends } = songWords(fixture(), new Map());
  const poster = posterRows(words, ends);
  for (const r of poster) {
    const room = roomRows(poster, r.index, r.index + r.items.length);
    assert.equal(room.length, 6);
    assert.equal(room[2].index, r.index);
    assert.equal(new Set(room.map((f) => f.order)).size, 6);
  }
  const turns = cubeTurns(100, 345);
  assert.deepEqual(turns, cubeTurns(100, 345));
  assert.equal(new Set(turns).size, 4);
  assert.ok(turns.every((n, i) => n !== -turns[i - 1]));
});
