import type { ReactNode } from "react";
import type { Settings } from "../settings";
import type { LiveMedia } from "../useMedia";
import { lightingEffects } from "../catalogue";
import { Light } from "./Light";
import { Choices, Panel, Toggle, Select, Range, Color } from "../ui";
import { limits, motions, behaviors, qualities, type Lighting } from "./model";
export function LightingStudio({
  settings,
  previewValue,
  media,
  change,
  visible,
  toggle,
  reset,
  children,
}: {
  settings: Settings;
  previewValue?: Settings["lighting"];
  media?: LiveMedia;
  change: (v: Lighting) => void;
  visible: boolean;
  toggle: (enabled: boolean) => void;
  reset: () => void;
  children: ReactNode;
}) {
  const v = settings.lighting,
    s = media?.snapshot;
  const album = v.mode === "Album colors";
  const audio = settings.audio.enabled && settings.audio.mode === "system";
  function patch(p: Partial<Lighting>) {
    change({ ...v, ...p });
  }
  function range(key: keyof typeof limits, label: string, unit = "%") {
    const [min, max] = limits[key];
    return (
      <Range
        label={label}
        value={v[key]}
        min={min}
        max={max}
        unit={unit}
        onChange={(x) => patch({ [key]: x })}
      />
    );
  }
  return (
    <div className="studio-top light-studio">
      <div className="light-left">
        <Panel className="controls">
          <Toggle
            label="Desktop lighting"
            checked={visible}
            onChange={toggle}
          />
          {visible && !settings.visual.gradient.edges.some(Boolean) && (
            <p className="media-note">
              All edges are off. Choose at least one under Display and edges.
            </p>
          )}
          {visible && (!v.opacity || !v.brightness) && (
            <p className="media-note">
              Raise brightness and opacity to see desktop lighting.
            </p>
          )}
          <div className="light-preview">
            <Light
              preview
              settings={previewValue ?? v}
              playback={s?.active != null ? s.playback : "missing"}
              edges={settings.visual.gradient.edges}
              reduced={settings.motion === "Reduced"}
              audio={audio}
              album={s?.artworkId != null ? s.palette.stops : undefined}
            />
            <strong>{v.effect}</strong>
            <small>
              {v.motion} ·{" "}
              {album
                ? s?.artworkId != null
                  ? "Album palette"
                  : "Fallback palette"
                : "Custom palette"}
            </small>
          </div>
          {v.motion === "Music Sync" && !audio && (
            <p className="media-note">
              Enable system audio analysis in Settings for Music Sync.
            </p>
          )}
          <Choices
            label="Lighting style"
            values={lightingEffects}
            value={v.effect}
            onChange={(effect) => patch({ effect })}
          />
          <Select
            label="Motion"
            options={motions}
            value={v.motion}
            onChange={(motion) => patch({ motion })}
          />
        </Panel>
        {children}
      </div>
      <div className="light-sections">
        <details open className="panel">
          <summary>Appearance</summary>
          <div className="controls">
            <Select
              label="Colour source"
              value={album ? "Album artwork" : "Custom"}
              options={["Album artwork", "Custom"]}
              onChange={(x) =>
                patch({ mode: x === "Custom" ? "Gradient" : "Album colors" })
              }
            />
            <Select
              label="Gradient colours"
              value={String(v.count)}
              options={["1", "2", "3"]}
              onChange={(x) =>
                patch({
                  count: Number(x),
                  mode: album ? "Album colors" : "Gradient",
                })
              }
            />
            {!album && (
              <>
                <Color
                  label="First colour"
                  value={v.color}
                  onChange={(color) => patch({ color })}
                />
                {range("primary", "First brightness")}
                {v.count === 3 && (
                  <>
                    <Color
                      label="Middle colour"
                      value={v.middle}
                      onChange={(middle) => patch({ middle })}
                    />
                    {range("secondary", "Middle brightness")}
                  </>
                )}
                {v.count > 1 && (
                  <>
                    <Color
                      label="End colour"
                      value={v.endColor}
                      onChange={(endColor) => patch({ endColor })}
                    />
                    {range("third", "End brightness")}
                  </>
                )}
              </>
            )}
            {range("brightness", "Brightness")}
            {range("saturation", "Saturation")}
            {range("intensity", "Glow intensity")}
            {range("thickness", "Rim thickness", " px")}
            {range("glow", "Inward spread", " px")}
            {range("opacity", "Opacity")}
            {range("corner", "Corner softness")}
            {range("transition", "Colour transition", " ms")}
          </div>
        </details>
        <details className="panel">
          <summary>Movement and sound</summary>
          <div className="controls">
            {range("speed", "Speed")}
            {range("amount", "Motion intensity")}
            {range("sensitivity", "Audio sensitivity")}
            {range("bass", "Bass influence")}
            {range("beat", "Beat influence")}
            {range("attack", "Attack", " ms")}
            {range("release", "Release", " ms")}
            {(["paused", "silent", "missing"] as const).map((key, i) => (
              <Select
                key={key}
                label={["Paused", "Silence", "No media session"][i]}
                value={v[key]}
                options={behaviors}
                onChange={(x) => patch({ [key]: x })}
              />
            ))}
          </div>
        </details>
        <details className="panel">
          <summary>Performance</summary>
          <div className="controls">
            <Select
              label="Quality"
              value={v.quality}
              options={qualities}
              onChange={(quality) => patch({ quality })}
            />
            <Select
              label="Frame limit"
              value={String(v.fps)}
              options={["30", "60"]}
              onChange={(x) => patch({ fps: Number(x) })}
            />
            <Toggle
              label="Automatic quality"
              checked={v.adaptive}
              onChange={(adaptive) => patch({ adaptive })}
            />
            <Toggle
              label="Reduced motion"
              checked={v.reduced}
              onChange={(reduced) => patch({ reduced })}
            />
          </div>
        </details>
        <button className="secondary" onClick={reset}>
          Reset lighting defaults
        </button>
      </div>
    </div>
  );
}
