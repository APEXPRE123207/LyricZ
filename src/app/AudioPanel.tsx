import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import {
  audioDefaults,
  validFrame,
  type AudioSettings,
  type AudioFrame,
  type Device,
} from "./audio";
import { Panel, Range, Toggle, Select } from "./ui";
import "./audio.css";

export function useAudioConfig(settings: AudioSettings, desktop: boolean) {
  const [error, setError] = useState("");
  useEffect(() => {
    if (!desktop) return;
    let current = true;
    void invoke("audio_config", { settings }).then(
      () => {
        if (current) setError("");
      },
      (e) => {
        if (current) setError(String(e));
      },
    );
    return () => {
      current = false;
    };
  }, [settings, desktop]);
  return error;
}

function Monitor({ value, error }: { value: AudioSettings; error: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState<AudioFrame>();
  const [failure, setFailure] = useState("");
  const { rate, enabled, mode } = value;
  useEffect(() => {
    let disposed = false;
    let timer: number;
    let generation = 0;
    let painted: AudioFrame | undefined;
    let lastReadout = -Infinity;
    const context = canvas.current?.getContext("2d");
    const color = getComputedStyle(document.documentElement)
      .getPropertyValue("--accent")
      .trim();
    async function read(token: number) {
      // The calibration meter can sample more slowly than native visual consumers.
      let delay = 1000 / Math.min(rate, 12);
      try {
        const next = await invoke<AudioFrame>("audio_read", {
          subscribe: true,
        });
        if (disposed || token !== generation) return;
        if (!validFrame(next)) throw Error("Unexpected analysis data");
        const unchanged =
          next.status === painted?.status &&
          next.timestampMs === painted.timestampMs;
        const stillSilent =
          next.silent &&
          painted?.silent &&
          next.status === painted.status &&
          next.device?.id === painted.device?.id &&
          next.loudness < 0.0001 &&
          painted.loudness < 0.0001 &&
          next.strength < 0.01 &&
          painted.strength < 0.01 &&
          next.bpm === painted.bpm &&
          next.discontinuities === painted.discontinuities &&
          next.updatesHz.toFixed(1) === painted.updatesHz.toFixed(1);
        // Keep the spectrum responsive without rebuilding every numeric label per sample.
        if (
          !unchanged &&
          !stillSilent &&
          (performance.now() - lastReadout >= 230 ||
            next.status !== painted?.status ||
            next.silent !== painted?.silent)
        ) {
          setFrame(next);
          lastReadout = performance.now();
        }
        setFailure("");
        if (next.status !== "active") delay = 500;
        else if (next.silent) delay = Math.max(delay, 200);
        if (
          context &&
          !unchanged &&
          (!next.silent || !painted?.silent || next.status !== painted.status)
        ) {
          const { width, height } = context.canvas;
          context.clearRect(0, 0, width, height);
          const step = width / next.spectrum.length;
          context.fillStyle = color || "#b6ee87";
          next.spectrum.forEach((v, i) => {
            const h = Math.max(
              2,
              height * Math.min(1, Math.log1p(100 * v) / Math.log(101)),
            );
            context.fillRect(i * step, height - h, step - 3, h);
          });
        }
        painted = next;
      } catch (e) {
        if (!disposed && token === generation) setFailure(String(e));
        delay = 1000;
      }
      if (!disposed && token === generation)
        timer = window.setTimeout(() => void read(token), delay);
    }
    function visibility() {
      generation++;
      painted = undefined;
      window.clearTimeout(timer);
      if (!disposed && enabled && mode === "system" && !document.hidden)
        void read(generation);
      else {
        context?.clearRect(0, 0, context.canvas.width, context.canvas.height);
        void invoke("audio_read", { subscribe: false }).catch(() => {});
      }
    }
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", visibility);
      visibility();
    };
  }, [rate, enabled, mode]);
  const active = enabled && mode === "system" ? frame : undefined;
  const state = !enabled
    ? "Disabled"
    : mode === "player"
      ? "Unsupported"
      : active?.status === "active"
        ? active.silent
          ? "Active · silence"
          : "Active"
        : (active?.status ?? "Starting");
  return (
    <Panel title="Audio diagnostics" className="controls audio-monitor">
      <div className="audio-row">
        <strong>{state}</strong>
        <span>{mode === "player" ? "Selected player" : "System output"}</span>
      </div>
      <span className="media-note">
        {active?.device?.name ??
          (enabled
            ? "Waiting for output"
            : "Enable audio analysis in Settings")}
      </span>
      {mode === "player" && (
        <p>
          Player isolation is unavailable. Choose Entire system output to
          analyze all playback on one device.
        </p>
      )}
      {(error || failure || active?.error) && (
        <p role="status">
          {error || failure || active?.error}{" "}
          {active?.error && "Retrying automatically."}
        </p>
      )}
      <canvas
        width="768"
        height="192"
        ref={canvas}
        aria-label="Logarithmic frequency spectrum"
      />
      <div className="audio-row media-note">
        <span>20 Hz</span>
        <span>1 kHz</span>
        <span>20 kHz</span>
      </div>
      {["Loudness", "Bass", "Low mids", "Midrange", "High mids", "Treble"].map(
        (label, i) => {
          const v =
            i === 0
              ? (active?.loudness ?? 0)
              : Math.sqrt(active?.bands[i - 1] ?? 0);
          return (
            <label className="audio-level" key={label}>
              {label}
              <meter min="0" max="1" value={Math.min(1, Math.sqrt(v))} />
              <output>
                {v > 0.0001 ? Math.round(20 * Math.log10(v)) + " dB" : "—"}
              </output>
            </label>
          );
        },
      )}
      <div className="audio-row">
        <strong>
          <span
            className="audio-pulse"
            style={{ opacity: 0.2 + 0.8 * (active?.strength ?? 0) }}
          />{" "}
          Beat
        </strong>
        <span>
          {active?.bpm
            ? "≈ " +
              Math.round(active.bpm) +
              " BPM · " +
              Math.round(active.confidence * 100) +
              "% confidence"
            : "Estimating tempo"}
        </span>
      </div>
      <span className="media-note">
        {active?.sampleRate ?? 0} Hz · {active?.updatesHz.toFixed(1) ?? 0}{" "}
        updates/s · {active?.discontinuities ?? 0} gaps
      </span>
      <span className="media-note">
        {active?.packetMs.toFixed(1) ?? 0} ms packet ·{" "}
        {active?.analysisMs.toFixed(2) ?? 0} ms processing
      </span>
    </Panel>
  );
}

export function AudioPanel({
  value,
  error,
  change,
}: {
  value: AudioSettings;
  error: string;
  change?: (s: AudioSettings) => void;
}) {
  const [devices, setDevices] = useState<Device[]>([]);
  const [deviceError, setDeviceError] = useState("");
  const listDevices = Boolean(change);
  useEffect(() => {
    if (!listDevices) return;
    let cancelled = false;
    let timer: number;
    async function refresh() {
      try {
        const list = await invoke<Device[]>("audio_devices");
        if (!cancelled) {
          setDevices(list);
          setDeviceError("");
        }
      } catch (e) {
        if (!cancelled) setDeviceError(String(e));
      }
      if (!cancelled) timer = window.setTimeout(() => void refresh(), 5000);
    }
    void refresh();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [listDevices]);
  const monitor = <Monitor value={value} error={error} />;
  if (!change) return monitor;
  function patch(p: Partial<AudioSettings>) {
    change?.({ ...value, ...p });
  }
  return (
    <div className="studio-top">
      <Panel title="Audio" className="controls">
        <Toggle
          label="Enable audio analysis"
          checked={value.enabled}
          onChange={(enabled) => patch({ enabled })}
        />
        <p className="media-note">
          Analyzes playback for visible audio meters and Music Sync lighting.
          Audio stays on this device and is never saved.
        </p>
        <Select
          label="Capture mode"
          options={["Entire system output", "Selected player (unsupported)"]}
          value={
            value.mode === "system"
              ? "Entire system output"
              : "Selected player (unsupported)"
          }
          onChange={(v) =>
            patch({ mode: v === "Entire system output" ? "system" : "player" })
          }
        />
        <label className="field">
          <span>Audio output device</span>
          <select
            disabled={value.mode === "player"}
            value={value.device}
            onChange={(e) => patch({ device: e.currentTarget.value })}
          >
            <option value="">Follow Windows default</option>
            {value.device && !devices.some((d) => d.id === value.device) && (
              <option value={value.device}>Disconnected output</option>
            )}
            {devices.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        {deviceError && <p>{deviceError}</p>}
        <Range
          label="Beat sensitivity"
          min={0}
          max={100}
          value={value.sensitivity}
          onChange={(sensitivity) => patch({ sensitivity })}
        />
        <Toggle
          label="Audio smoothing"
          checked={value.smoothing}
          onChange={(smoothing) => patch({ smoothing })}
        />
        <Range
          label="Attack"
          min={1}
          max={250}
          unit=" ms"
          value={value.attack}
          onChange={(attack) => patch({ attack })}
        />
        <Range
          label="Release"
          min={20}
          max={2000}
          unit=" ms"
          value={value.release}
          onChange={(release) => patch({ release })}
        />
        <Range
          label="Update rate"
          min={5}
          max={60}
          unit=" Hz"
          value={value.rate}
          onChange={(rate) => patch({ rate })}
        />
        <Select
          label="Spectrum bands"
          options={["32", "64"]}
          value={String(value.resolution)}
          onChange={(v) => patch({ resolution: v === "64" ? 64 : 32 })}
        />
        <button
          className="secondary"
          onClick={() => change({ ...audioDefaults })}
        >
          Reset audio defaults
        </button>
      </Panel>
      {monitor}
    </div>
  );
}
