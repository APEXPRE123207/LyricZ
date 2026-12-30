/// <reference types="vite/client" />
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./app/app.css";
import "./app/visual.css";
import "./app/lyrics.css";
import "./app/stage.css";
import "./app/finish.css";
import { VisualSurface } from "./app/VisualSurface";
import { actVisual } from "./platform/visual";
import { isDesktop } from "./platform/desktop";

// The foreground WebView can still dismiss visuals if global registration failed.
if (isDesktop())
  window.addEventListener(
    "keydown",
    (event) => {
      if (
        event.ctrlKey &&
        event.altKey &&
        event.shiftKey &&
        event.code === "KeyH"
      ) {
        event.preventDefault();
        if (!event.repeat) void actVisual("hideAll");
      }
    },
    true,
  );

const surface = new URLSearchParams(window.location.search).get("surface");
const visual =
  surface === "presentation" ||
  surface === "lyrics-overlay" ||
  surface === "lighting-overlay";
if (visual) document.documentElement.dataset.surface = surface;

const root = document.getElementById("root");

if (!root) {
  throw new Error("Lyricz root element is missing");
}

if (import.meta.env.VITE_STYLE_AUDIT === "phase5e")
  import("../tests/stage").then((m) => m.show(root));
else if (import.meta.env.VITE_STYLE_AUDIT)
  import("../tests/audit").then((m) => m.show(root));
else
  createRoot(root, {
    onUncaughtError(error) {
      console.error("Lyricz render failure", error);
      if (isDesktop() && surface !== "lighting-overlay")
        void actVisual("hideAll").catch(() => {});
      if (!visual)
        root.textContent =
          "Lyricz could not display this view. Please restart from the tray.";
    },
  }).render(
    <StrictMode>
      {visual ? <VisualSurface role={surface} /> : <App />}
    </StrictMode>,
  );
