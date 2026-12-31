import test from "node:test";
import assert from "node:assert/strict";
import {
  wordScore,
  starPath,
  arrival,
} from "../src/app/lyrics-renderer/wordPath.ts";
import { fixture, symbols } from "../src/app/lyrics-renderer/fixture.ts";

test("Ship keeps words separate with either LRC whitespace convention", () => {
  const doc = fixture("word"),
    row = doc.lines[1];
  const words = wordScore(row, null, symbols(doc, "high"));
  assert.deepEqual(
    words.map((w) => w.text),
    row.text.split(" "),
  );
  assert.equal(words.filter((w) => w.emoji).length, 2);
  assert.deepEqual(
    words.map((w) => w.start),
    [4000, 5000, 6000, 7000],
  );
  const packed = {
    ...row,
    tokens: row.text
      .split(/(?<= )/)
      .map((text, id) => ({ id, text, startMs: null, endMs: null })),
  };
  assert.deepEqual(
    wordScore(packed, null, []).map((w) => w.text),
    words.map((w) => w.text),
  );
});

test("line-only cues interpolate inside the line without changing the source", () => {
  const line = fixture("line").lines[0];
  const score = wordScore({ ...line, endMs: null }, 3150, []);
  assert.equal(score[0].start, 0);
  assert.ok(Math.abs(score.at(-1).end - 3150) < 0.01);
  assert.ok(score.every((w) => w.end > w.start));
  assert.ok(line.tokens.every((w) => w.startMs === null));
});

test("constellation chooses distinct distant cells and retraces them on seek", () => {
  for (const aspect of [0.55, 1.6, 5]) {
    for (let count = 1; count <= 9; count++) {
      const plan = starPath(count, 36, aspect);
      assert.deepEqual(plan, starPath(count, 36, aspect));
      assert.notDeepEqual(plan, starPath(count, 37, aspect));
      const { path, cols, rows } = plan;
      assert.equal(path.length, count);
      const cells = new Set(
        path.map(
          ({ x, y }) => Math.floor(x * cols) + cols * Math.floor(y * rows),
        ),
      );
      assert.equal(cells.size, count);
      assert.ok(
        path.every(
          ({ x, y }) =>
            x > 0.36 / cols && x < 1 - 0.36 / cols && y > 0 && y < 1,
        ),
      );
      for (let i = 1; i < count; i++)
        assert.ok(
          Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) >
            0.14,
        );
    }
  }
});
test("a connector arrives at the actual word onset even when seeking", () => {
  const words = wordScore(fixture().lines[2], null, []);
  for (const speed of [50, 100, 180]) {
    assert.equal(arrival(words, 1, 8000, speed), 0);
    assert.equal(arrival(words, 1, 9000, speed), 1);
    assert.ok(
      arrival(words, 1, 8900, speed) < 1 && arrival(words, 1, 8900, speed) > 0,
    );
  }
});
