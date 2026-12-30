import type { Display } from "../platform/visual";
import { Panel, Range, Toggle, Choices } from "./ui";
import type { VisualController } from "./useVisual";
import {
  defaultGeometry,
  edgeNames,
  presentationModes,
  type Geometry,
  type Gradient,
  type VisualPreferences,
} from "./visualSettings";

type Editor = {
  visual: VisualPreferences;
  change: (value: VisualPreferences) => void;
  manager: VisualController;
};
const modes = ["minimal", "artwork", "lyrics"] as const;
function MonitorPicker({
  label,
  value,
  displays = [],
  change,
}: {
  label: string;
  value: string | null;
  displays?: Display[];
  change: (value: string | null) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select
        value={value ?? ""}
        onChange={(event) => change(event.currentTarget.value || null)}
      >
        <option value="">Automatic · primary display</option>
        {value && !displays.some((display) => display.id === value) && (
          <option value={value}>{value} · unavailable</option>
        )}
        {displays.map((display) => (
          <option key={display.id} value={display.id}>
            {display.name} · {display.bounds.width} × {display.bounds.height} ·{" "}
            {Math.round(display.scale * 100)}%
            {display.primary ? " · primary" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PresentationControls({ visual, change, manager }: Editor) {
  const mode = presentationModes[modes.indexOf(visual.mode)];
  return (
    <Panel title="Presentation" className="controls">
      <Choices
        label="Presentation mode"
        values={presentationModes}
        value={mode}
        onChange={(name) =>
          change({ ...visual, mode: modes[presentationModes.indexOf(name)] })
        }
      />
      <div className="visual-actions">
        <button
          className="secondary primary-action"
          onClick={() => void manager.action("openPresentation")}
        >
          Open presentation
        </button>
        {manager.view?.visibility.presentation && (
          <button
            className="secondary"
            onClick={() => void manager.action("exitPresentation")}
          >
            Exit presentation
          </button>
        )}
        <button
          className="secondary"
          onClick={() => void manager.action("ambientDesktop")}
        >
          Ambient Desktop
        </button>
      </div>
      {manager.error && (
        <p className="media-note" role="alert">
          {manager.error}
        </p>
      )}
    </Panel>
  );
}

export function VisualSettingsPanel({ visual, change, manager }: Editor) {
  return (
    <>
      <PresentationControls {...{ visual, change, manager }} />
      <Panel title="Presentation display" className="controls">
        <MonitorPicker
          label="Presentation monitor"
          value={visual.presentationMonitor}
          displays={manager.view?.displays}
          change={(presentationMonitor) =>
            change({ ...visual, presentationMonitor })
          }
        />
        <Toggle
          label="Open fullscreen"
          checked={visual.fullscreen}
          onChange={(fullscreen) => change({ ...visual, fullscreen })}
        />
        <Toggle
          label="Show clock"
          checked={visual.clock}
          onChange={(clock) => change({ ...visual, clock })}
        />
        <Toggle
          label="Show date"
          checked={visual.date}
          onChange={(date) => change({ ...visual, date })}
        />
        <Toggle
          label="Show track information"
          checked={visual.track}
          onChange={(track) => change({ ...visual, track })}
        />
        <Toggle
          label="Show playback controls"
          checked={visual.controls}
          onChange={(controls) => change({ ...visual, controls })}
        />
      </Panel>
      <Panel title="Ambient Desktop" className="controls">
        <Toggle
          label="Include floating lyrics"
          checked={visual.ambientLyrics}
          onChange={(ambientLyrics) => change({ ...visual, ambientLyrics })}
        />
        <Toggle
          label="Include edge lighting"
          checked={visual.ambientLighting}
          onChange={(ambientLighting) => change({ ...visual, ambientLighting })}
        />
        <button
          className="secondary"
          onClick={() => void manager.action("hideAll")}
        >
          Hide all visual windows
        </button>
        <p className="media-note">
          {manager.view?.shortcut
            ? "Emergency shortcut: Ctrl + Alt + Shift + H."
            : "Global shortcut unavailable. Use Hide all visual windows in Control Centre."}
        </p>
      </Panel>
    </>
  );
}

export function LyricsOverlayControls({ visual, change, manager }: Editor) {
  const visibility = manager.view?.visibility;
  const fields: Array<[keyof Geometry, string, number, number]> = [
    ["x", "Left offset", 0, 16000],
    ["y", "Top offset", 0, 16000],
    ["width", "Width", 240, 8000],
    ["height", "Height", 100, 8000],
  ];
  return (
    <Panel title="Floating lyrics" className="controls">
      <MonitorPicker
        label="Lyrics monitor"
        value={visual.lyricsMonitor}
        displays={manager.view?.displays}
        change={(lyricsMonitor) => change({ ...visual, lyricsMonitor })}
      />
      <Range
        label="Lyrics overlay opacity"
        value={visual.lyricsOpacity}
        min={10}
        max={100}
        onChange={(lyricsOpacity) => change({ ...visual, lyricsOpacity })}
      />
      <div className="visual-geometry">
        {fields.map(([field, label, min, max]) => (
          <label className="field" key={field}>
            <span>{label} · DIP</span>
            <input
              type="number"
              key={visual.lyricsGeometry[field]}
              min={min}
              max={max}
              defaultValue={visual.lyricsGeometry[field]}
              onBlur={(event) => {
                const input = event.currentTarget;
                if (Number.isInteger(input.valueAsNumber)) {
                  const value = Math.min(
                    max,
                    Math.max(min, input.valueAsNumber),
                  );
                  if (value !== visual.lyricsGeometry[field])
                    change({
                      ...visual,
                      lyricsGeometry: {
                        ...visual.lyricsGeometry,
                        [field]: value,
                      },
                    });
                  input.value = String(value);
                } else input.value = String(visual.lyricsGeometry[field]);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </label>
        ))}
      </div>
      <div className="visual-actions">
        <button
          className="secondary"
          onClick={() =>
            void manager.action(
              visibility?.lyrics ? "hideLyrics" : "showLyrics",
            )
          }
        >
          {visibility?.lyrics ? "Hide lyrics overlay" : "Show lyrics overlay"}
        </button>
        <button
          className="secondary"
          onClick={() =>
            void manager.action(
              visibility?.editing ? "cancelLyrics" : "editLyrics",
            )
          }
        >
          {visibility?.editing ? "Cancel edit" : "Edit position and size"}
        </button>
        <button
          className="secondary"
          onClick={() =>
            change({ ...visual, lyricsGeometry: defaultGeometry() })
          }
        >
          Reset overlay geometry
        </button>
      </div>
      {manager.error && (
        <p className="media-note" role="alert">
          {manager.error}
        </p>
      )}
    </Panel>
  );
}

export function LightingOverlayControls({ visual, change, manager }: Editor) {
  const gradient = visual.gradient;
  const set = (patch: Partial<Gradient>) =>
    change({ ...visual, gradient: { ...gradient, ...patch } });
  return (
    <Panel title="Display and edges" className="controls">
      <MonitorPicker
        label="Lighting monitor"
        value={visual.lightingMonitor}
        displays={manager.view?.displays}
        change={(lightingMonitor) => change({ ...visual, lightingMonitor })}
      />
      <div className="visual-geometry">
        {edgeNames.map((edge, index) => (
          <Toggle
            key={edge}
            label={`${edge} edge`}
            checked={gradient.edges[index]}
            onChange={(enabled) => {
              const edges = [...gradient.edges] as Gradient["edges"];
              edges[index] = enabled;
              set({ edges });
            }}
          />
        ))}
      </div>

      {manager.error && (
        <p className="media-note" role="alert">
          {manager.error}
        </p>
      )}
    </Panel>
  );
}
