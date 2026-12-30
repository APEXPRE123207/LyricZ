import { createRoot } from "react-dom/client";
import { Demo } from "../src/app/Demo";
import { label } from "../src/app/lyrics-renderer/fixture";
import { renderers } from "../src/app/lyrics-renderer/Reference";
import { defaultAppearance } from "../src/app/lyricAppearance";
export function show(root) {
  const names = [...renderers.keys()],
    tree = createRoot(root);
  let group = 0,
    position = Number(location.hash.split(":")[1] || 4800),
    paused = !!location.hash,
    reduced = false,
    frequency = "medium",
    timing = "word",
    accent = "#6de8d7",
    start = performance.now();
  function draw() {
    const list = location.hash.startsWith("#grid:")
      ? [2, 1, 13, 15]
      : import.meta.env?.VITE_PROFILE_5E === "yes"
        ? [13]
        : location.hash
          ? [Number(location.hash.slice(1).split(":")[0])]
          : [
              [2, 1, 13, 15],
              [0, 3, 4, 5],
              [6, 7, 8, 9],
              [10, 11, 12, 14],
              [16, 17, 18],
            ][group];
    tree.render(
      <div
        style={{
          height: "100vh",
          display: "grid",
          gridTemplateColumns: list.length > 1 ? "1fr 1fr" : "1fr",
          gridAutoRows: list.length > 1 ? "50%" : "100%",
        }}
      >
        {list.map((i) => (
          <section
            key={i}
            style={{
              position: "relative",
              minWidth: 0,
              overflow: "hidden",
              background:
                "radial-gradient(ellipse at 20% 0%,#213750,transparent 64%),radial-gradient(ellipse at 92% 100%,#392645,transparent 60%),#090d19",
            }}
          >
            <small
              style={{
                position: "absolute",
                left: "4%",
                top: "5%",
                fontSize: "clamp(12px,1.3vw,22px)",
                color: "#b6c8dd",
              }}
            >
              {String(i + 1).padStart(2, "0")}　{label(names[i])}
            </small>
            <Demo
              appearance={{
                ...defaultAppearance,
                style: names[i],
                frequency,
                reduced,
              }}
              position={position}
              paused={paused}
              timing={timing}
              accent={accent}
            />
          </section>
        ))}
      </div>,
    );
  }
  if (import.meta.env?.VITE_PROFILE_5E === "yes") {
    const report = document.createElement("output");
    Object.assign(report.style, {
      position: "absolute",
      bottom: "2%",
      left: "4%",
      color: "white",
    });
    document.body.append(report);
    let last = 0;
    const deltas = [];
    function frame(now) {
      if (last) deltas.push(now - last);
      last = now;
      if (now - start < 24000) {
        requestAnimationFrame(frame);
        return;
      }
      deltas.sort((a, b) => a - b);
      report.textContent =
        "24s RAF / " +
        deltas.length +
        " intervals / median " +
        deltas[Math.floor(deltas.length * 0.5)]?.toFixed(1) +
        " ms / p95 " +
        deltas[Math.floor(deltas.length * 0.95)]?.toFixed(1) +
        " ms";
    }
    requestAnimationFrame(frame);
  }
  window.onkeydown = (e) => {
    if (/^[1-5]$/.test(e.key)) group = Number(e.key) - 1;
    if (e.key === "r") reduced = !reduced;
    if (e.key === "e")
      frequency = { medium: "high", high: "off", off: "low", low: "medium" }[
        frequency
      ];
    if (e.key === "t")
      timing = { word: "line", line: "none", none: "word" }[timing];
    if (e.key === "c") accent = accent === "#ff9871" ? "#6de8d7" : "#ff9871";
    if ([" ", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      position =
        (24000 +
          position +
          (paused ? 0 : performance.now() - start) +
          (e.key === " " ? 0 : e.key === "ArrowLeft" ? -4000 : 4000)) %
        24000;
      start = performance.now();
      if (e.key === " ") paused = !paused;
    }
    draw();
  };
  draw();
}
