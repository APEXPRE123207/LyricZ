import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { fixture } from "../src/app/lyrics-renderer/fixture.ts";
import { defaultAppearance } from "../src/app/lyricAppearance.ts";
import { walkPoint } from "../src/app/lyrics-renderer/walk.ts";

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
  assert.match(render("Native Design Map", 3), /03 OF 5/);
  for (const style of ["Record", "Magnetic Rose"])
    assert.equal(render(style, 0).split("mag-word").length - 1, 4);
});
