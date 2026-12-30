import { useState } from "react";
import { artworkStyles } from "../catalogue";
import { Panel, Select, Range, Toggle, Color } from "../ui";
import type { Settings } from "../settings";
import { Artwork } from "./Artwork";
import {
  pendingCover,
  initial,
  modes,
  controls,
  palettes,
  qualities,
  type Art,
  type Style,
} from "./model";
import "./studio.css";
export function ArtworkStudio({
  settings,
  previewValue,
  status,
  id,
  value: v,
  change,
  enabled,
  toggle,
}: {
  settings: Settings;
  previewValue?: Art;
  status?: string;
  id: number | null;
  value: Art;
  change: (value: Art) => void;
  enabled: boolean;
  toggle: (value: boolean) => void;
}) {
  const [compare, setCompare] = useState(false),
    [other, setOther] = useState<Style>("Original"),
    [horizontal, setHorizontal] = useState(false),
    [divider, setDivider] = useState(50);
  const s = v.style,
    c = v.styles[s] ?? controls;
  const set = (patch: Partial<Art>) => change({ ...v, ...patch });
  const tune = (patch: Partial<typeof controls>) =>
    set({ styles: { ...v.styles, [s]: { ...c, ...patch } } });
  const range = (key: keyof Art, label: string, min = 0, max = 100) => (
    <Range
      label={label}
      value={Number(v[key])}
      min={min}
      max={max}
      onChange={(x) => set({ [key]: x })}
    />
  );
  const dial = (
    key: keyof typeof controls,
    label: string,
    min = 0,
    max = 100,
  ) => (
    <Range
      label={label}
      value={Number(c[key])}
      min={min}
      max={max}
      onChange={(x) => tune({ [key]: x })}
    />
  );
  const audio = settings.audio.enabled && settings.audio.mode === "system";
  const pointer = ["Microdots", "Original", "Point Cloud"].includes(s);
  return (
    <div className="studio-top">
      <div className="light-left">
        <Panel className="controls">
          <div className="preview-label">
            <span>
              {v.offline || id == null ? "Offline · Solstice" : "Current cover"}
            </span>
            <span>
              {s}
              {compare ? " / " + other : ""}
            </span>
          </div>
          <div className="art-window" style={{ borderRadius: v.radius }}>
            {enabled ? (
              <div
                style={{
                  transform: "scale(" + (compare ? 1 : v.scale / 100) + ")",
                  opacity: v.opacity / 100,
                  width: "100%",
                  height: "100%",
                }}
              >
                <Artwork
                  value={previewValue ?? v}
                  id={id}
                  pending={pendingCover(status)}
                  audio={audio}
                  reduced={settings.motion === "Reduced"}
                  preview
                  other={compare ? other : undefined}
                  horizontal={horizontal}
                  divider={divider}
                />
              </div>
            ) : (
              "Artwork paused"
            )}
            {enabled && compare && (
              <input
                type="range"
                style={{
                  background:
                    "linear-gradient(to right, transparent calc(" +
                    divider +
                    "% - 1px), white " +
                    divider +
                    "%, transparent calc(" +
                    divider +
                    "% + 1px))",
                }}
                className={"divider" + (horizontal ? " down" : "")}
                onDoubleClick={() => setDivider(50)}
                title="Double-click to centre"
                aria-valuetext={`${divider}% ${s}`}
                aria-label="Reveal first style"
                min="0"
                max="100"
                value={divider}
                onChange={(e) => setDivider(+e.target.value)}
              />
            )}
          </div>
          <Toggle
            label="Compare styles"
            checked={compare}
            onChange={(x) => {
              setCompare(x);
              if (other === s)
                setOther(s === "Original" ? "Liquid" : "Original");
            }}
          />
          {compare && (
            <>
              <Select
                label="Second style"
                value={other}
                options={artworkStyles}
                onChange={setOther}
              />
              <Toggle
                label="Top and bottom"
                checked={horizontal}
                onChange={setHorizontal}
              />
            </>
          )}
        </Panel>
        <Panel title="Artwork styles">
          <div className="art-grid">
            {artworkStyles.map((style, i) => (
              <button
                key={style}
                data-art-style={style}
                aria-pressed={s === style}
                onClick={() => set({ style })}
              >
                <span>
                  {["◩", "⠿", "⌗", "Aa", "≋", "▦", "◉", "⠵", "∿", "❖"][i]}
                </span>
                {style}
              </button>
            ))}
          </div>
        </Panel>
      </div>
      <div className="light-sections">
        <Panel className="controls" title="Playback">
          <button
            className="secondary"
            onClick={() =>
              document
                .getElementById("background-controls")
                ?.scrollIntoView({ block: "start" })
            }
          >
            Immersive backgrounds ↓
          </button>
          <Toggle label="Enable artwork" checked={enabled} onChange={toggle} />
          <Toggle
            label="Use offline artwork"
            checked={v.offline}
            onChange={(offline) => set({ offline })}
          />
          <Select
            label="Animation"
            options={modes}
            value={v.mode}
            onChange={(mode) => set({ mode })}
          />
          <Select
            label="Quality"
            options={qualities}
            value={v.quality}
            onChange={(quality) => set({ quality })}
          />
          <Select
            label="Frame limit"
            options={["30 FPS", "60 FPS"]}
            value={v.fps + " FPS"}
            onChange={(x) => set({ fps: parseInt(x) })}
          />
          <Toggle
            label="Reduced motion"
            checked={v.reduced}
            onChange={(reduced) => set({ reduced })}
          />
          {v.mode === "Music reactive" && !audio && (
            <small>
              Enable system output analysis in Settings for music response.
            </small>
          )}
        </Panel>
        <Panel className="controls" title={s}>
          {!["Original", "Liquid"].includes(s) &&
            dial("density", "Density", 10)}
          {!["Original", "Liquid"].includes(s) &&
            dial("size", "Element size", 10, 160)}
          {s === "Microdots" && dial("spacing", "Spacing")}
          {s === "Point Cloud" && dial("depth", "Depth")}
          {s === "Liquid" && dial("distortion", "Distortion")}
          {s === "Pixel Art" && dial("quantize", "Quantization")}
          {s === "Original" && (
            <>
              {dial("breathing", "Breathing")}
              {dial("rotation", "Rotation")}
              {dial("rgb", "RGB shift")}
            </>
          )}
          {(s === "Original" || s === "Point Cloud") &&
            dial("parallax", "Parallax")}
          {pointer && (
            <Toggle
              label="Pointer interaction"
              checked={c.pointer}
              onChange={(pointer) => tune({ pointer })}
            />
          )}
          {["Codestyle", "Halftone", "Headliner"].includes(s) && (
            <>
              <Select
                label="Palette"
                value={c.palette}
                options={palettes}
                onChange={(palette) => tune({ palette })}
              />
              {c.palette === "Custom" && (
                <Color
                  label="Ink"
                  value={c.ink}
                  onChange={(ink) => tune({ ink })}
                />
              )}
            </>
          )}
        </Panel>
        {v.mode !== "Static" && (
          <Panel className="controls" title="Motion">
            {range("speed", "Speed", 10, 200)}
            {range("intensity", "Intensity")}
            {v.mode === "Music reactive" && (
              <>
                {range("sensitivity", "Sensitivity")}
                {range("bass", "Bass influence")}
                {range("beat", "Beat influence")}
              </>
            )}
          </Panel>
        )}
        <Panel className="controls" title="Finish">
          {range("brightness", "Brightness", 10, 200)}
          {range("contrast", "Contrast", 10, 200)}
          {range("saturation", "Saturation", 0, 200)}
          {range("glow", "Glow")}
          {range("scale", "Scale", 60, 130)}
          {range("opacity", "Opacity", 10)}
          {range("radius", "Corner radius", 0, 40)}
          <button onClick={() => change({ ...initial, styles: {} })}>
            Reset artwork defaults
          </button>
        </Panel>
      </div>
    </div>
  );
}
