import test from "node:test";
import assert from "node:assert/strict";
import {
  trailPhase,
  nodeLayout,
  typedCount,
  routeCapacity,
} from "../src/app/lyrics-renderer/routes.ts";
import { graphemes } from "../src/app/lyrics-renderer/segments.ts";
import { walkPoint, travelProgress } from "../src/app/lyrics-renderer/walk.ts";
import { wordFrequency } from "../src/app/lyricAppearance.ts";

test("typing follows graphemes through reverse seeks and short cues", () => {
  const word = { text: "e\u0301👩‍🚀go", start: 400, end: 600, emoji: "" };
  const length = graphemes(word.text).length;
  assert.equal(length, 4);
  assert.deepEqual(
    [399, 400, 480, 599, 401].map((t) =>
      typedCount(word, length, t, 100, false),
    ),
    [0, 1, 3, 4, 1],
  );
  assert.equal(typedCount(word, length, 0, 100, true), 4);
  for (const styleIcons of [true, false])
    assert.equal(
      wordFrequency({
        style: "Codestyle Visual",
        frequency: "low",
        styleIcons,
      }),
      styleIcons ? "every" : "off",
    );
});
test("every branch and strand has a distinct, repeatable word position", () => {
  for (const web of [true, false]) {
    assert.equal(routeCapacity(210, web), 4);
    for (let n = 1; n <= routeCapacity(1800, web); n++) {
      const nodes = nodeLayout(n, web, 5);
      assert.deepEqual(nodes, nodeLayout(n, web, 5));
      assert.equal(new Set(nodes.map((p) => JSON.stringify(p))).size, n);
      nodes.forEach(({ x, y }, i) => {
        assert.ok(x > 0 && x < 1 && y > 0 && y < 1);
        if (web)
          assert.ok(
            Math.abs(Math.hypot((x - 0.5) / 0.31, (y - 0.5) / 0.32) - 1) < 1e-6,
          );
        else if (i)
          assert.ok(
            x > nodes[i - 1].x && (y - 0.5) * (nodes[i - 1].y - 0.5) < 0,
          );
      });
    }
  }
});

test("branch and web tips keep moving for the full cue, including slow lines", () => {
  const word = { text: "glow", emoji: "", start: 310, end: 2310 };
  for (const speed of [50, 100, 200]) {
    const phases = Array.from({ length: 101 }, (_, i) =>
      trailPhase(word, 310 + i * 20, speed),
    );
    assert.equal(phases[0], 0);
    assert.equal(phases.at(-1), 1);
    assert.ok(phases.slice(1).every((v, i) => v > phases[i]));
  }
});
test("map has substantial spacing regardless of song length and lands by the cue", () => {
  for (let i = 1; i < 180; i++) {
    const a = walkPoint(i - 1, 180),
      b = walkPoint(i, 180);
    assert.ok(b.x - a.x > 180);
    assert.deepEqual(b, walkPoint(i, 400));
  }
  for (const span of [240, 2000, 9000])
    for (const speed of [50, 100, 200]) {
      assert.equal(travelProgress(-5, span, speed), 0);
      assert.equal(travelProgress(span, span, speed), 1);
    }
  assert.ok(travelProgress(500, 1500, 100) > travelProgress(500, 4000, 100));
});
