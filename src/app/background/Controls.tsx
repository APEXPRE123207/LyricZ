import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Panel, Range, Select, Toggle, Color } from "../ui";
import { VisualSettingsPanel } from "../VisualControls";
import type { VisualController } from "../useVisual";
import type { VisualPreferences } from "../visualSettings";
import type { Settings } from "../settings";
import { modes, qualities } from "../artwork/model";
import {
  asset,
  defaults,
  effects,
  fields,
  identity,
  orders,
  resolve,
  scopes,
  sources,
  type Choice,
  type Scene,
  type Scope,
  type Track,
} from "./model";
type Props = {
  settings: Settings;
  save: (v: Scene) => void;
  visual: VisualPreferences;
  change: (v: VisualPreferences) => void;
  manager: VisualController;
  track?: Track;
  toggle: (name: "Lyrics" | "Lighting", v: boolean) => void;
};
export function BackgroundControls({
  settings,
  save,
  track,
  toggle,
  ...editor
}: Props) {
  const { visual, change } = editor,
    v = settings.scene,
    c = v.choice,
    b = visual.background;
  const [status, message] = useState("");
  const set = (patch: Partial<Scene>) => save({ ...v, ...patch });
  const choose = (patch: Partial<Choice>) =>
    set({ choice: { ...c, ...patch } });
  const selected = resolve(v, track);
  const active = selected.source;
  const video = active === "Local video" || active === "Track video",
    file = video || active === "Local image",
    gradient = active === "Album gradient",
    flat = active === "Solid colour",
    transparent = active === "Transparent";
  const range = (
    key: keyof Scene,
    label: string,
    min = 0,
    max = 100,
    unit = "%",
  ) => (
    <Range
      label={label}
      value={Number(v[key])}
      min={min}
      max={max}
      unit={unit}
      onChange={(n) => set({ [key]: n })}
    />
  );
  const adjust = (
    key: "dim" | "opacity" | "blur" | "saturation",
    label: string,
    max: number,
  ) => (
    <Range
      label={label}
      value={b[key]}
      min={0}
      max={max}
      unit={key === "blur" ? " px" : "%"}
      onChange={(n) => change({ ...visual, background: { ...b, [key]: n } })}
    />
  );
  function assign(scope: Scope, choice = c) {
    const key = identity(scope, track);
    if (!key) return;
    const rest = v.profiles.filter((a) => a.scope !== scope || a.key !== key);
    if (rest.length >= 300) {
      message("Remove a saved assignment first.");
      return;
    }
    set({
      profiles: [{ scope, key, choice }, ...rest],
      choice: { ...c, source: "Automatic" },
    });
    message("Saved · " + scope + " override");
  }
  async function pick() {
    message("Choosing file…");
    try {
      const id = await invoke<string | null>("choose_background", { video });
      if (!id) {
        message("");
        return;
      }
      if (c.source === "Track video") {
        assign("Track", { ...c, source: "Local video", video: id });
        return;
      }
      choose(video ? { video: id } : { image: id });
      message("Selected · open presentation to check playback");
    } catch (e) {
      message(String(e));
    }
  }
  return (
    <>
      <div className="studio-top" id="background-controls">
        <div className="light-sections">
          <Panel className="controls" title="Immersive background">
            <Toggle
              label="Enable background"
              checked={v.enabled}
              onChange={(enabled) => set({ enabled })}
            />
            <Select
              label="Background source"
              options={sources}
              value={c.source}
              onChange={(source) => {
                message("");
                choose({ source });
              }}
            />
            {c.source === "Automatic" && (
              <small>
                Now using {active}. Global default ·{" "}
                {v.global?.source ?? "Animated artwork"}.
              </small>
            )}
            {transparent && (
              <small>
                Open presentation starts Ambient Desktop with your floating
                lyrics and lighting selections. Your wallpaper stays unchanged.
              </small>
            )}
            {flat && c.source !== "Automatic" && (
              <Color
                label="Solid colour"
                value={c.color}
                onChange={(color) => choose({ color })}
              />
            )}
            {gradient && c.source !== "Automatic" && (
              <>
                <Select
                  label="Gradient"
                  options={fields}
                  value={c.field}
                  onChange={(field) => choose({ field })}
                />
                <Toggle
                  label="Custom palette"
                  checked={c.custom}
                  onChange={(custom) => choose({ custom })}
                />
                {c.custom &&
                  (["color", "second", "third"] as const).map((k, i) => (
                    <Color
                      key={k}
                      label={"Stop " + (i + 1)}
                      value={c[k]}
                      onChange={(x) => choose({ [k]: x })}
                    />
                  ))}
              </>
            )}
            {gradient && (
              <Toggle
                label="Fine grain"
                checked={v.noise}
                onChange={(noise) => set({ noise })}
              />
            )}
            {file && c.source !== "Automatic" && (
              <>
                <button
                  className="secondary"
                  disabled={
                    c.source === "Track video" && !identity("Track", track)
                  }
                  onClick={() => void pick()}
                >
                  {c.source === "Track video"
                    ? "Choose video for current track"
                    : video
                      ? "Choose local video"
                      : "Choose local image"}
                </button>
                <small>
                  {asset(selected)
                    ? "Local reference · " + asset(selected)?.slice(0, 8)
                    : "No file selected. Using animated artwork."}{" "}
                  {video ? "Muted · MP4/H.264 or WebM where supported." : ""}
                </small>
              </>
            )}
            {status && <small role="status">{status}</small>}
            {!transparent && (
              <>
                <Select
                  label="Transition"
                  options={effects}
                  value={v.transition}
                  onChange={(transition) => set({ transition })}
                />
                {v.transition !== "Immediate" &&
                  range("duration", "Duration", 0, 4000, " ms")}
              </>
            )}
          </Panel>
          <Panel title="Background assignments" className="controls">
            <Select
              label="Automatic priority"
              options={orders}
              value={v.order}
              onChange={(order) => set({ order })}
            />
            <small>
              {track?.title || "Play a track to save assignments"}{" "}
              {track?.artist}
            </small>
            {!["Transparent", "Automatic", "Track video"].includes(
              c.source,
            ) && (
              <div className="visual-actions">
                <button
                  className="secondary"
                  disabled={asset(c) === ""}
                  onClick={() => {
                    set({ global: c, choice: { ...c, source: "Automatic" } });
                    message("Saved global default");
                  }}
                >
                  Set global default
                </button>
                {scopes.map((scope) => (
                  <button
                    className="secondary"
                    key={scope}
                    disabled={!identity(scope, track) || asset(c) === ""}
                    onClick={() => assign(scope)}
                  >
                    Save for {scope.toLowerCase()}
                  </button>
                ))}
              </div>
            )}
            {v.global && (
              <button
                className="secondary"
                onClick={() => set({ global: null })}
              >
                Clear global default
              </button>
            )}
            {v.profiles.length > 0 && (
              <details>
                <summary>Manage assignments ({v.profiles.length})</summary>
                {v.profiles.map((item, i) => (
                  <p key={i}>
                    {item.scope} ·{" "}
                    {item.key.replace(/[\[\]"]/g, "").replace(",", " · ")} ·{" "}
                    {item.choice.source}{" "}
                    <button
                      className="secondary"
                      onClick={() =>
                        set({ profiles: v.profiles.filter((x) => x !== item) })
                      }
                    >
                      Remove
                    </button>
                  </p>
                ))}
              </details>
            )}
            <button
              className="secondary"
              onClick={() => set({ ...defaults, profiles: v.profiles })}
            >
              Reset background · keep assignments
            </button>
          </Panel>
        </div>
        <div className="light-sections">
          {!transparent && (
            <Panel title="Appearance" className="controls">
              {!flat && !gradient && (
                <>
                  <Select
                    label="Scaling"
                    options={
                      file ? ["Fit", "Fill", "Stretch"] : ["Fit", "Fill"]
                    }
                    value={
                      v.stretch && file
                        ? "Stretch"
                        : b.fit === "fit"
                          ? "Fit"
                          : "Fill"
                    }
                    onChange={(x) => {
                      set({ stretch: x === "Stretch" });
                      change({
                        ...visual,
                        background: { ...b, fit: x === "Fit" ? "fit" : "fill" },
                      });
                    }}
                  />
                  {range("zoom", "Zoom", 50, 220)}
                  {range("x", "Horizontal position")}
                  {range("y", "Vertical position")}
                </>
              )}
              {adjust("opacity", "Opacity", 100)}
              {adjust("dim", "Dimming", 90)}
              {!flat && (
                <>
                  {adjust("blur", "Blur", 36)}
                  {adjust("saturation", "Saturation", 200)}
                  {range("brightness", "Brightness", 10, 200)}
                  {range("contrast", "Contrast", 0, 200)}
                </>
              )}
            </Panel>
          )}
          {(file || gradient) && (
            <Panel title="Motion and performance" className="controls">
              <Select
                label="Motion"
                options={modes}
                value={v.mode}
                onChange={(mode) => set({ mode })}
              />
              {v.mode !== "Static" && (
                <>
                  {range("speed", "Motion speed", 5, 200)}
                  {file && range("parallax", "Parallax")}
                  {v.mode === "Music reactive" &&
                    range("sensitivity", "Audio sensitivity")}
                  <Select
                    label="Effects frame limit"
                    options={["30 FPS", "60 FPS"]}
                    value={v.fps + " FPS"}
                    onChange={(x) => set({ fps: parseInt(x) })}
                  />
                </>
              )}
              {gradient && (
                <Select
                  label="Gradient quality"
                  options={qualities}
                  value={v.quality}
                  onChange={(quality) => set({ quality })}
                />
              )}
              {video && (
                <>
                  {range("videoRate", "Playback speed", 25, 200)}
                  <Select
                    label="Maximum video height"
                    options={["720p", "1080p", "2160p"]}
                    value={v.maxVideo + "p"}
                    onChange={(x) => set({ maxVideo: parseInt(x) })}
                  />
                  <Toggle
                    label="Pause with music"
                    checked={v.pause}
                    onChange={(pause) => set({ pause })}
                  />
                </>
              )}
              <Toggle
                label="Reduced motion"
                checked={v.reduced}
                onChange={(reduced) => set({ reduced })}
              />
              <small>
                Hidden surfaces suspend automatically. Video runs at its native
                cadence.
              </small>
            </Panel>
          )}
          <Panel title="Composition" className="controls">
            <Toggle
              label="Enable lyrics"
              checked={settings.enabled.Lyrics}
              onChange={(x) => toggle("Lyrics", x)}
            />
            <Toggle
              label="Desktop lighting"
              checked={settings.enabled.Lighting}
              onChange={(x) => toggle("Lighting", x)}
            />
            <Toggle
              label="Small cover"
              checked={v.smallCover}
              onChange={(smallCover) => set({ smallCover })}
            />
            <Toggle
              label="Playback progress"
              checked={v.progress}
              onChange={(progress) => set({ progress })}
            />
            {range("vertical", "Lyrics position", 20, 80)}
            {range("margin", "Safe margin", 0, 18)}
          </Panel>
        </div>
      </div>
      <VisualSettingsPanel {...editor} />
    </>
  );
}
