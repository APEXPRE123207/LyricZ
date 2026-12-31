import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fixture } from "../src/app/lyrics-renderer/fixture.ts";
import { defaultAppearance } from "../src/app/lyricAppearance.ts";
import { grid, traceLeg, walkPoint } from "../src/app/lyrics-renderer/walk.ts";

test("the waterfront includes a distinct stop per line and retraces on seek", () => {
  const points = Array.from({ length: 180 }, (_, i) => walkPoint(i, 180));
  assert.equal(new Set(points.map((p) => JSON.stringify(p))).size, 180);
  assert.deepEqual(points[0], walkPoint(0, 1));
  assert.deepEqual(points[99], walkPoint(99, 180));
  assert.deepEqual(points.at(-1), walkPoint(201, 180));
});
test("native histories skip gaps and future lines, including after backward seeks", async (t) => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: "automatic" },
    appType: "custom",
  });
  t.after(() => server.close());
  const { renderers } = await server.ssrLoadModule(
    "/src/app/lyrics-renderer/Reference.tsx",
  );
  const doc = fixture();
  doc.lines[1].gap = true;
  const render = (style, i) =>
    renderToStaticMarkup(
      createElement(renderers.get(style).render, {
        appearance: { ...defaultAppearance, style },
        document: doc,
        current: doc.lines[i],
        annotations: new Map(),
        activeWord: -1,
        compact: false,
        viewport: { width: 640, height: 420 },
        reduced: false,
      }),
    );
  for (const [style, cls] of [
    ["Native Design", "ns-bubble"],
    ["Native Design Money", "ns-payment"],
    ["Native Design Notifications", "ns-note"],
  ]) {
    const html = render(style, 3);
    assert.equal(html.split(cls).length - 1, 3);
    assert.ok(
      !html.includes(doc.lines[1].text) && !html.includes(doc.lines[4].text),
    );
    assert.equal(render(style, 0).split(cls).length - 1, 1);
    if (cls === "ns-payment") assert.match(html, /SIMULATED/);
  }
  const map = render("Native Design Map", 3);
  assert.match(map, /ns-pin-label/);
  assert.match(map, /ns-compass/);
  assert.match(map, /ns-stop.*ns-pin-label.*ns-pin"/);
  assert.doesNotMatch(map, /WALK|ns-place|ns-route/);
  for (const style of ["Codestyle", "Codestyle Visual"]) {
    const html = render(style, 3);
    assert.match(html, /class="editor-num">3<\/span>/);
    assert.equal(html.split("editor-num").length - 1, 3);
    assert.ok(!html.includes(doc.lines[1].text));
  }
  for (const style of ["Record", "Magnetic Rose"])
    assert.equal(render(style, 0).split("mag-word").length - 1, 4);
});

test("the blue route and moving pin stay on the painted streets, including corners", () => {
  const { width, height, tilt } = grid;
  const project = ({ x, y }) => [
    (x + tilt * y) / (1 + tilt ** 2) / width,
    (y - tilt * x) / (1 + tilt ** 2) / height,
  ];
  for (let index = 0; index < 180; index++) {
    for (const phase of [0, 0.1, 0.35, 0.5, 0.75, 0.99, 1]) {
      const leg = traceLeg(index, phase);
      const pin = walkPoint(index + phase, 181);
      assert.ok(Math.hypot(pin.x - leg.at(-1).x, pin.y - leg.at(-1).y) < 1e-7);
      for (let i = 1; i < leg.length; i++) {
        const a = project(leg[i - 1]),
          b = project(leg[i]);
        assert.ok(
          a.some(
            (x, j) =>
              Math.abs(x - b[j]) < 1e-7 && Math.abs(x - Math.round(x)) < 1e-7,
          ),
        );
      }
    }
  }
});
