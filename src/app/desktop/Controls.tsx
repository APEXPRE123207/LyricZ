import { invoke } from "@tauri-apps/api/core";
import { useState, type ReactNode } from "react";
import { Panel, Toggle, Select, Range } from "../ui";
import { defaultSettings, encodeSettings, type Settings } from "../settings";
import {
  defaults,
  commands,
  labels,
  profiles,
  clicks,
  idleModes,
  groups,
  preferences,
} from "./preferences";
import { capture, portable, parsePreset, importConfig } from "./presets";
import { native, type Desktop } from "./useDesktop";
import "./desktop.css";
const names = ["Lyrics", "Lighting", "Artwork"];
function download(name: string, data: string, notify: (s: string) => void) {
  void invoke<boolean>("export_json", {
    data,
    preset: name === "Lyricz preset",
  }).then(
    (ok) => notify(ok ? "Saved " + name : "Save cancelled"),
    (err) => notify(String(err)),
  );
}
function FileInput({
  label,
  read,
  note,
}: {
  label: string;
  read: (text: string) => void;
  note: (msg: string) => void;
}) {
  return (
    <label className="secondary file-select">
      {label}
      <input
        type="file"
        accept=".json"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            if (file.size > 2000000) throw Error("File exceeds 2 MB");
            read(await file.text());
          } catch (error) {
            note(String(error));
          }
        }}
      />
    </label>
  );
}
export function Favourites({
  ui,
  index,
  quick = false,
}: {
  ui: Desktop;
  index: number;
  quick?: boolean;
}) {
  const { d, setD, selected, select } = ui,
    list = d.favourites[index],
    value = selected[index];
  const save = (items: string[]) =>
    setD({
      favourites: d.favourites.map((old, i) => (i === index ? items : old)),
    });
  if (!list.length && quick) return null;
  return (
    <div className="desk-row">
      {!quick && (
        <button
          className="secondary"
          aria-pressed={list.includes(value)}
          onClick={() =>
            save(
              list.includes(value)
                ? list.filter((x) => x !== value)
                : [...list, value],
            )
          }
        >
          {list.includes(value) ? "★ Unfavourite" : "☆ Favourite"} {value}
        </button>
      )}
      {list.map((item, i) => (
        <span className="desk-pair" key={item}>
          <button
            aria-pressed={item === value}
            onClick={() => select(index, item)}
          >
            {item}
          </button>
          {!quick && i > 0 && (
            <button
              aria-label={"Move " + item + " first"}
              onClick={() => save([item, ...list.filter((x) => x !== item)])}
            >
              ↤
            </button>
          )}
        </span>
      ))}
    </div>
  );
}
export function Quick({ ui }: { ui: Desktop }) {
  const { s, presets, save, apply, note } = ui;
  const [index, pick] = useState(0),
    [name, rename] = useState("");
  const p = presets[index],
    title = name.trim() || p?.name || "";
  function add(item: typeof p) {
    if (presets.length >= 64) {
      note("Limit of 64 presets");
      return;
    }
    save([...presets, item]);
    pick(presets.length);
    rename("");
    note("Saved " + item.name);
  }
  function edit(next: typeof p) {
    save(presets.map((x, i) => (i === index ? next : x)));
    rename("");
    note("Updated " + next.name);
  }
  return (
    <Panel className="controls quick">
      <div className="desk-row">
        <button className="secondary" onClick={() => ui.run("mini")}>
          Minimal Player
        </button>
        <button className="secondary" onClick={() => ui.run("immersive")}>
          Immersive
        </button>
        <button className="secondary" onClick={() => void native("tray")}>
          Hide to tray
        </button>
        <button className="secondary" onClick={() => void native("menu")}>
          Tray menu
        </button>
      </div>
      {names.map((n, i) => (
        <Favourites key={n} ui={ui} index={i} quick />
      ))}
      <div className="preset-strip" aria-label="Apply a preset">
        {presets.map((item, i) => (
          <button
            key={i}
            title={[
              item.look.lyrics.style,
              item.look.lighting.effect,
              item.look.artwork.style,
            ].join(" · ")}
            onClick={() => {
              pick(i);
              rename("");
              apply(item);
            }}
          >
            <i
              aria-hidden="true"
              style={{ filter: "hue-rotate(" + i * 53 + "deg)" }}
            />
            {item.name}
          </button>
        ))}
      </div>
      <details>
        <summary>Manage presets</summary>
        <div className="desk-row">
          <select
            aria-label="Saved presets"
            value={index}
            onChange={(e) => {
              pick(+e.target.value);
              rename("");
            }}
          >
            {presets.map((entry, i) => (
              <option key={i} value={i}>
                {entry.name}
              </option>
            ))}
          </select>
          {p && (
            <button className="secondary" onClick={() => apply(p)}>
              Apply preset
            </button>
          )}
        </div>

        <div className="desk-row">
          <input
            type="text"
            placeholder={p?.name ?? "Preset name"}
            maxLength={60}
            aria-label="Preset name"
            value={name}
            onChange={(e) => rename(e.target.value)}
          />
          <button
            className="secondary"
            disabled={!name.trim()}
            onClick={() => add(capture(name, s))}
          >
            Save new
          </button>
          {p && (
            <>
              <button
                className="secondary"
                disabled={!name.trim()}
                onClick={() => edit({ ...p, name: title })}
              >
                Rename
              </button>
              <button
                className="secondary"
                onClick={() =>
                  add({ ...p, name: (p.name + " copy").slice(0, 60) })
                }
              >
                Duplicate
              </button>
              <button
                className="secondary"
                onClick={() => {
                  if (
                    confirm(
                      "Replace " +
                        p.name +
                        " with the current visual settings?",
                    )
                  )
                    edit(capture(title, s));
                }}
              >
                Update from current
              </button>
              <button
                className="secondary"
                onClick={() => {
                  if (confirm("Delete " + p.name + "?")) {
                    save(presets.filter((x) => x !== p));
                    pick(0);
                    rename("");
                  }
                }}
              >
                Delete
              </button>
              <button
                className="secondary"
                onClick={() =>
                  download(
                    "Lyricz preset",
                    JSON.stringify(
                      { version: 1, preset: portable(p) },
                      null,
                      2,
                    ),
                    note,
                  )
                }
              >
                Export preset
              </button>
            </>
          )}
          <FileInput
            label="Import preset"
            note={note}
            read={(text) => {
              const file = JSON.parse(text);
              if (file.version !== 1) throw Error("Unsupported preset version");
              add(parsePreset(file.preset, true));
            }}
          />
        </div>
        <small>
          Exports omit file references, track assignments, monitors and device
          settings.
        </small>
      </details>
      {ui.status && <small role="status">{ui.status}</small>}
    </Panel>
  );
}
export function Welcome({ ui }: { ui: Desktop }) {
  const [step, next] = useState(0);
  const done = () => ui.setD({ onboarded: true });
  return (
    <div className="welcome">
      <Panel className="controls">
        <small>▮▎▮　 LYRICZ　 /　 {step + 1} of 3</small>
        <h2>
          {["Meet your music", "Make it yours", "Keep Lyricz close"][step]}
        </h2>
        {step === 0 ? (
          <>
            <p>
              Start playback in a player that shares Windows media controls,
              such as Media Player or Spotify. Availability depends on the
              player.
            </p>
            <p>
              Local lyrics work offline. Online lookup sends track metadata to
              LRCLIB only when you enable it in Lyrics Studio.
            </p>
            <Toggle
              label="Analyze system playback"
              checked={ui.s.audio.enabled}
              onChange={(enabled) =>
                ui.set({ ...ui.s, audio: { ...ui.s.audio, enabled } })
              }
            />
            <small>
              WASAPI analyzes system output locally. Lyricz does not use your
              microphone or save audio.
            </small>
          </>
        ) : step === 1 ? (
          <>
            <p>
              Choose a lyrics style. Use the studios for emoji frequency,
              music-reactive lighting, animated covers and video backgrounds.
            </p>
            <Select
              label="First lyrics style"
              options={groups[0]}
              value={ui.s.lyrics.style}
              onChange={(name) => ui.select(0, name)}
            />
            <p>
              Open a floating Minimal Player, immersive artwork or lyrics, or
              click-through desktop overlays.
            </p>
          </>
        ) : (
          <>
            <p>
              Open Quick access for presets. Right-click the tray icon for
              playback, favourites and Quit. Press Ctrl + Alt + Shift + H to
              hide all visuals.
            </p>
            <Toggle
              label="Close to tray"
              checked={ui.d.close}
              onChange={(close) => ui.setD({ close })}
            />
          </>
        )}
        <div className="desk-row">
          <button className="secondary" onClick={done}>
            Skip
          </button>
          <button
            className="secondary primary-action"
            onClick={() => (step === 2 ? done() : next(step + 1))}
          >
            {step === 2 ? "Finish" : "Continue"}
          </button>
        </div>
      </Panel>
    </div>
  );
}
const categories = [
  "General",
  "Media players",
  "Appearance",
  "Lyrics",
  "Lighting",
  "Artwork and backgrounds",
  "Audio analysis",
  "Shortcuts",
  "Startup",
  "Performance",
  "Diagnostics",
] as const;
type Category = (typeof categories)[number];
export function Preferences({
  ui,
  children,
  go,
  reset,
}: {
  ui: Desktop;
  children: ReactNode[];
  go: (
    name:
      "Lyrics Studio" | "Lighting Studio" | "Artwork Studio" | "Diagnostics",
  ) => void;
  reset: () => void;
}) {
  const [tab, choose] = useState<Category>("General");
  const { d, setD, s, set } = ui;
  const toggle = (k: keyof typeof d, label: string) => (
    <Toggle label={label} checked={!!d[k]} onChange={(x) => setD({ [k]: x })} />
  );
  const [audio, appearance, players, visual] = children;
  function clear() {
    const clean = defaultSettings();
    const replace = (...keys: (keyof Settings)[]) =>
      set({ ...s, ...Object.fromEntries(keys.map((k) => [k, clean[k]])) });
    const prefs = (...keys: (keyof typeof d)[]) =>
      setD(Object.fromEntries(keys.map((k) => [k, defaults[k]])));
    switch (tab) {
      case "General":
        prefs(
          "close",
          "single",
          "double",
          "showLyrics",
          "showLighting",
          "resume",
          "stop",
          "timeout",
          "missing",
          "pause",
          "dim",
          "compact",
          "seek",
          "autoHide",
        );
        set((old) => ({
          ...old,
          visual: { ...old.visual, pinned: false, mini: null },
        }));
        break;
      case "Media players":
        replace("players");
        break;
      case "Appearance":
        replace("theme", "accent", "motion", "scale", "enabled");
        break;
      case "Lyrics":
        replace("lyrics", "lyricsOnline");
        break;
      case "Lighting":
        replace("lighting");
        break;
      case "Artwork and backgrounds":
        replace("artwork", "visual", "scene");
        break;
      case "Audio analysis":
        replace("audio");
        break;
      case "Shortcuts":
        prefs("keys");
        break;
      case "Startup":
        ui.startupChange(false);
        prefs(
          "startHidden",
          "restore",
          "restorePresentation",
          "allowFullscreen",
          "waitForMusic",
        );
        break;
      case "Performance":
        prefs("battery", "power", "awake");
        break;
    }
  }
  const geo = s.visual.mini ?? { width: 440, height: 460, x: 70, y: 70 };
  return (
    <>
      <Panel className="controls">
        <div className="desk-row">
          {categories.map((t) => (
            <button
              key={t}
              className="secondary"
              aria-pressed={t === tab}
              onClick={() => choose(t)}
            >
              {t}
            </button>
          ))}
        </div>
        {ui.status && <small role="status">{ui.status}</small>}
        {tab !== "Diagnostics" && (
          <button
            className="secondary"
            onClick={() => {
              if (confirm("Reset " + tab + " preferences?")) clear();
            }}
          >
            Reset {tab.toLowerCase()}
          </button>
        )}
      </Panel>
      {tab === "General" && (
        <>
          <Panel title="About Lyricz" className="controls">
            <strong>Lyricz　 /　 Windows · 0.1.0 RC</strong>
            <p className="media-note">
              Synchronized type, living covers and ambient light. Audio analysis
              stays on this computer.
            </p>
            <small>
              Ctrl+Alt+Shift+H hides visuals while Lyricz has focus. See the
              licenses folder beside the installed app for third-party notices.
            </small>
          </Panel>
          <Panel title="Control Centre" className="controls">
            {toggle("close", "Close to system tray")}
            {(["single", "double"] as const).map((k) => (
              <Select
                key={k}
                label={k === "single" ? "Single click" : "Double click"}
                options={clicks}
                value={d[k]}
                onChange={(value) => setD({ [k]: value })}
              />
            ))}
            <div className="desk-row">
              <button
                className="secondary"
                onClick={() => setD({ onboarded: false })}
              >
                Welcome tour
              </button>
              <button className="secondary" onClick={() => void native("quit")}>
                Quit Lyricz
              </button>
            </div>
          </Panel>
          <Panel title="Playback rules" className="controls">
            {toggle("showLyrics", "Show floating lyrics on play")}
            {toggle("showLighting", "Show lighting on play")}
            {toggle("resume", "Resume enabled overlays on play")}
            {toggle("stop", "Hide visuals on stop")}
            {toggle("pause", "Pause animation with playback")}
            {toggle("dim", "Dim lighting during silence")}
            <Range
              label="Idle timeout · 0 disables"
              min={0}
              max={120}
              unit=" min"
              value={d.timeout}
              onChange={(timeout) => setD({ timeout })}
            />
            <Select
              label="No media session"
              options={idleModes}
              value={d.missing}
              onChange={(missing) => setD({ missing })}
            />
          </Panel>
          <Panel title="Minimal Player" className="controls">
            {toggle("compact", "Compact layout")}
            {toggle("autoHide", "Hide controls after inactivity")}
            {toggle("seek", "Allow seeking when supported")}
            <Toggle
              label="Always on top"
              checked={s.visual.pinned}
              onChange={(pinned) =>
                set({ ...s, visual: { ...s.visual, pinned } })
              }
            />
            {(["width", "height", "x", "y"] as const).map((k) => (
              <Range
                key={k}
                label={"Player " + k}
                value={geo[k]}
                min={k === "width" ? 320 : k === "height" ? 180 : 0}
                max={k.length > 1 ? 1200 : 4000}
                unit=" px"
                onChange={(n) =>
                  set({
                    ...s,
                    visual: { ...s.visual, mini: { ...geo, [k]: n } },
                  })
                }
              />
            ))}
          </Panel>
          <Panel title="Configuration" className="controls">
            <div className="desk-row">
              <button
                className="secondary"
                onClick={() =>
                  download("Lyricz settings", encodeSettings(s), ui.note)
                }
              >
                Export configuration
              </button>
              <FileInput
                label="Import configuration"
                note={ui.note}
                read={(text) => {
                  const imported = importConfig(text, s);
                  if (
                    confirm(
                      "Import validated preferences? This keeps your consent, device and shortcut settings.",
                    )
                  ) {
                    set(imported);
                    ui.note("Configuration imported");
                  }
                }}
              />
              <button
                className="secondary"
                onClick={() => {
                  if (
                    confirm(
                      "Reset all preferences and disable startup? Saved presets, imported files and lyrics remain.",
                    )
                  ) {
                    ui.startupChange(false);
                    reset();
                  }
                }}
              >
                Reset all preferences
              </button>
            </div>
            <small>
              Configuration files can contain local preferences and track
              metadata. Share portable presets instead.
            </small>
          </Panel>
        </>
      )}
      {tab === "Media players" && players}
      {tab === "Appearance" && appearance}
      {tab === "Audio analysis" && audio}
      {tab === "Artwork and backgrounds" && visual}
      {(
        [
          "Lyrics",
          "Lighting",
          "Artwork and backgrounds",
          "Diagnostics",
        ] as Category[]
      ).includes(tab) && (
        <button
          className="secondary"
          onClick={() =>
            go(
              tab === "Lyrics"
                ? "Lyrics Studio"
                : tab === "Lighting"
                  ? "Lighting Studio"
                  : tab === "Diagnostics"
                    ? "Diagnostics"
                    : "Artwork Studio",
            )
          }
        >
          Open {tab}
        </button>
      )}
      {tab === "Startup" && (
        <Panel title="Windows sign-in" className="controls">
          <Toggle
            label="Launch at sign-in"
            checked={ui.startup}
            onChange={ui.startupChange}
          />
          {toggle("startHidden", "Start in tray at sign-in")}
          {toggle("restore", "Restore enabled overlays")}
          {toggle("restorePresentation", "Open saved presentation")}
          {d.restorePresentation &&
            toggle("allowFullscreen", "Allow saved fullscreen at sign-in")}
          {toggle("waitForMusic", "Wait for playback before opening visuals")}
        </Panel>
      )}
      {tab === "Performance" && (
        <Panel title="Rendering and power" className="controls">
          <Select
            label="Profile"
            value={d.power}
            options={profiles}
            onChange={(power) => setD({ power })}
          />
          {toggle("battery", "Power Saver on battery")}
          {toggle("awake", "Keep screen awake during playback")}
          <small>
            {ui.battery ? "Battery" : "AC or unknown"} · Custom follows Studio
            settings. Balanced uses 30 FPS. Performance uses 60 FPS. Power Saver
            reduces quality and audio updates.
          </small>
        </Panel>
      )}
      {tab === "Shortcuts" && (
        <Panel title="Global shortcuts" className="controls">
          <small>
            Focus a field and press two or three modifiers plus a letter, number
            or F1–F12. Backspace disables it. The emergency chord also works
            inside Lyricz.
          </small>
          {commands.map((k) => (
            <label key={k} className="field">
              <span>{labels[k]}</span>
              <input
                aria-label={labels[k]}
                placeholder="Disabled"
                readOnly
                value={d.keys[k]}
                onKeyDown={(e) => {
                  if (e.key === "Tab") return;
                  e.preventDefault();
                  e.stopPropagation();
                  const code = e.code || e.key.toUpperCase();
                  const mods = [
                    e.ctrlKey ? "Ctrl" : "",
                    e.altKey ? "Alt" : "",
                    e.shiftKey ? "Shift" : "",
                  ].filter(Boolean);
                  if (e.key === "Backspace" || e.key === "Delete")
                    setD({ keys: { ...d.keys, [k]: "" } });
                  else if (
                    mods.length >= 2 &&
                    /^(Key[A-Z]|Digit[0-9]|[A-Z0-9]|F([1-9]|1[0-2]))$/.test(
                      code,
                    )
                  ) {
                    const keys = {
                      ...d.keys,
                      [k]: [...mods, code.replace(/^Key|^Digit/, "")].join("+"),
                    };
                    if (
                      new Set(Object.values(keys).filter(Boolean)).size !==
                      Object.values(keys).filter(Boolean).length
                    )
                      ui.note("Duplicate shortcut");
                    else {
                      setD({ keys: preferences({ keys }).keys });
                      ui.note("Shortcut updated");
                    }
                  }
                }}
              />
            </label>
          ))}
          {ui.errors.map((msg) => (
            <small key={msg} role="alert">
              {msg}
            </small>
          ))}
        </Panel>
      )}
    </>
  );
}
