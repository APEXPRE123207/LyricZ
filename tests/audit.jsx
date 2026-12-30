import { createRoot } from "react-dom/client";
import {
  renderers,
  referenceRenderer,
} from "../src/app/lyrics-renderer/Reference";
import { defaultAppearance } from "../src/app/lyricAppearance";
export function show(root) {
  const tree = createRoot(root);
  let group = 2,
    reduced = false,
    tick = 0;
  const names = [...renderers.keys()];
  function draw() {
    const list =
      group === 8
        ? ["Record"]
        : group < 3
          ? names.slice([0, 8, 13][group], [8, 13, 19][group])
          : ["Reference", "Silk", "Constellation", "Record"][group - 3]
            ? [["Reference", "Silk", "Constellation", "Record"][group - 3]]
            : [names[tick % names.length]];
    const start = performance.now();
    const line = (id, text) => ({
      id,
      startMs: start,
      text,
      tokens: text.split(/( )/).map((text, id) => ({ id, text })),
    });
    const current = line(
      tick + 2,
      tick % 2 ? "Moon over the bay" : "Moon in the mist",
    );
    tree.render(
      <div
        style={{
          display: "grid",
          gridTemplateColumns: list.length > 1 ? "1fr 1fr" : "1fr",
          height: "100vh",
          background: "#111525",
          color: "white",
        }}
      >
        {list.map((name) => {
          const View = (renderers.get(name) ?? referenceRenderer).render;
          return (
            <div
              key={name}
              style={{
                display: "grid",
                position: "relative",
                alignItems: "center",
                border: "1px solid #364056",
                padding: "0 36px",
                minWidth: 0,
              }}
            >
              <small style={{ position: "absolute", top: 5, left: 10 }}>
                {name} {reduced ? "still" : ""}
              </small>
              <div
                className="live-lyrics"
                data-motion={reduced ? "reduced" : "normal"}
                style={{
                  fontSize: list.length > 1 ? 24 : 42,
                  "--lyric-accent": "#77dcfa",
                  "--lyric-inactive": "#c4bdda",
                }}
              >
                <View
                  appearance={defaultAppearance}
                  document={{ timing: "line" }}
                  reduced={reduced}
                  current={current}
                  previous={line(1, "The sky is clear")}
                  next={line(0, "Follow the tide")}
                  annotations={
                    new Map([
                      [
                        current.id,
                        [
                          {
                            lineId: current.id,
                            id: "x",
                            firstToken: 0,
                            lastToken: 0,
                            afterUtf16: 4,
                            value: "🌙",
                          },
                        ],
                      ],
                    ])
                  }
                  activeWord={0}
                  viewport={{ width: 480, height: 175 }}
                  sample={(now) => ({
                    playback: "playing",
                    rate: 1,
                    position: now,
                    wordProgress: null,
                  })}
                />
              </div>
            </div>
          );
        })}
        {group === 8 && (
          <div
            className="edge-surface"
            style={{
              "--edge-a": "#67dfbf",
              "--edge-b": "#9a79ff",
              "--edge-c": "#ff8855",
              "--edge-line": "6px",
              "--edge-spread": "90px",
              "--edge-intensity": 0.8,
            }}
          >
            {["top", "right", "bottom", "left"].map((edge) => (
              <div key={edge} className={"edge edge-" + edge}>
                <span />
              </div>
            ))}
          </div>
        )}
      </div>,
    );
  }
  window.onkeydown = (e) => {
    if (e.key === "r") reduced = !reduced;
    else if (/^[1-8]$/.test(e.key)) group = Number(e.key) - 1;
    draw();
  };
  if (import.meta.env.VITE_STYLE_AUDIT === "profile") {
    [3, 4, 5, 6, 8, 7].forEach((g, i) =>
      setTimeout(
        () => {
          group = g;
          reduced = false;
          draw();
        },
        45000 + i * 35000,
      ),
    );
  }
  draw();
  setInterval(() => {
    tick++;
    draw();
  }, 2200);
}
