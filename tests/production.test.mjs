import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { defaultAppearance } from "../src/app/lyricAppearance.ts";

test("every renderer preserves annotated Unicode, compact layout and untimed fallback", async (t) => {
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
  assert.equal(renderers.size, 19);
  const text = "Moon " + "বাংলা 東京 🎵 ".repeat(14);
  const line = {
    id: 1,
    text,
    tokens: [
      { id: 1, text: "Moon" },
      { id: 2, text: text.slice(4) },
    ],
    startMs: 0,
  };
  const annotations = new Map([
    [
      1,
      [
        {
          id: "moon",
          lineId: 1,
          firstToken: 1,
          lastToken: 1,
          afterUtf16: 4,
          value: "🌙",
        },
      ],
    ],
  ]);
  for (const [style, { render, definition }] of renderers) {
    const props = {
      appearance: { ...defaultAppearance, style, frequency: "high" },
      document: { timing: "line", lines: [line] },
      current: line,
      annotations,
      activeWord: -1,
      compact: true,
      viewport: { width: 0, height: NaN },
      reduced: true,
    };
    const html = renderToStaticMarkup(createElement(render, props));
    assert.ok(html.includes('data-design="' + definition.id + '"'));
    assert.match(html, /data-density="compact"/);
    assert.match(html, /Moon<span/);
    assert.equal(html.split("🌙").length, 2);
    assert.ok(html.includes(text.slice(4)));
    assert.doesNotMatch(html, /word-current|NaN/);
    const plain = renderToStaticMarkup(
      createElement(render, {
        ...props,
        document: { ...props.document, timing: "none" },
        annotations: new Map(),
      }),
    );
    assert.match(plain, /plain-lyrics/);
    assert.ok(plain.includes(text));
    assert.doesNotMatch(plain, /🌙/);
  }
});
