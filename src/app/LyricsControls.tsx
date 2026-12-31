import { useState } from "react";
import { isDesktop } from "../platform/desktop";
import { editLyrics, type Edit, type LyricsState } from "../platform/lyrics";
import { statuses } from "./LiveLyrics";
import { lyricsProjectUrl } from "./settings";
import { Panel, Range, Toggle } from "./ui";
import type { LiveLyrics } from "./useLyrics";

export type OnlineSettings = { enabled: boolean; contact: string };

function duration(seconds: number | null) {
  return seconds == null
    ? "Unknown length"
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function LyricsControls({
  lyrics,
  online,
  changeOnline,
  global,
  setGlobal,
}: {
  lyrics: LiveLyrics;
  online: OnlineSettings;
  changeOnline: (value: OnlineSettings) => void;
  global: number;
  setGlobal: (value: number) => void;
}) {
  const { state } = lyrics;
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [offset, setOffset] = useState<{ generation: number; value: number }>();
  const generation = state?.generation;
  const hasTrack = generation != null;
  async function perform(edit: Edit) {
    if (generation == null) return;
    setError("");
    try {
      await editLyrics(generation, edit);
    } catch (error) {
      setError(String(error));
    }
  }
  async function importFile(file: File) {
    setError("");
    if (file.size > 256 * 1024) {
      setError("Choose an LRC or UTF-8 TXT file no larger than 256 KiB");
      return;
    }
    try {
      const text = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      }).decode(await file.arrayBuffer());
      await perform({ kind: "import", name: file.name, text });
    } catch {
      setError("This file could not be read as UTF-8 text");
    }
  }
  const displayed =
    offset && offset.generation === generation
      ? offset.value
      : (state?.trackOffsetMs ?? 0);
  return (
    <>
      <Panel title="Lyrics sources" className="controls">
        <p className="media-note" role="status">
          {statuses[state?.status ?? "noTrack"]}
          {state?.provider
            ? ` · ${state.provider === "lrclib" ? "LRCLIB" : "Local file"} · ${state.timing} timing`
            : ""}
        </p>
        <Toggle
          label="Enable online lookup with LRCLIB"
          checked={online.enabled}
          onChange={(enabled) =>
            changeOnline({
              ...online,
              enabled,
              contact:
                enabled && !online.contact.trim()
                  ? lyricsProjectUrl
                  : online.contact,
            })
          }
        />
        <p className="media-note">
          Online lookup sends track metadata to LRCLIB. Lyricz uses its project
          homepage to identify requests by default. You can edit it below.
        </p>
        {online.enabled && (
          <label className="field">
            <span>LRCLIB project homepage or contact email</span>
            <input
              type="text"
              maxLength={200}
              key={online.contact}
              defaultValue={online.contact}
              onBlur={(event) =>
                changeOnline({
                  ...online,
                  contact: event.currentTarget.value.trim() || lyricsProjectUrl,
                })
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </label>
        )}
        <div className="visual-actions">
          <label className="field lyric-file">
            <span>Import local lyrics</span>
            <input
              type="file"
              accept=".lrc,.txt,text/plain"
              disabled={!hasTrack || !isDesktop()}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void importFile(file);
                event.currentTarget.value = "";
              }}
            />
          </label>
          <button
            type="button"
            className="secondary"
            disabled={!hasTrack}
            onClick={() => void perform({ kind: "retry" })}
          >
            Refresh lyrics
          </button>
          {state?.manual && (
            <button
              type="button"
              className="secondary"
              onClick={() => void perform({ kind: "restore" })}
            >
              Remove override and restore automatic lookup
            </button>
          )}
        </div>
        {online.enabled && (
          <form
            className="lyric-search"
            onSubmit={(event) => {
              event.preventDefault();
              void perform({ kind: "search", query });
            }}
          >
            <label className="field">
              <span>Find a different recording</span>
              <input
                type="search"
                maxLength={180}
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
              />
            </label>
            <button
              className="secondary"
              disabled={
                !hasTrack || !query.trim() || state?.status === "searching"
              }
            >
              Search LRCLIB
            </button>
          </form>
        )}
        {state?.candidates.map((candidate) => (
          <div className="lyric-result" key={candidate.id}>
            <div>
              <strong>{candidate.trackName}</strong>
              <span>
                {[
                  candidate.artistName,
                  candidate.albumName,
                  duration(candidate.duration),
                  candidate.instrumental
                    ? "Instrumental"
                    : candidate.hasWordSync
                      ? "Word timing"
                      : candidate.hasSyncedLyrics
                        ? "Line timing"
                        : "Plain",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
            <button
              className="secondary"
              type="button"
              onClick={() => void perform({ kind: "select", id: candidate.id })}
            >
              Use this recording
            </button>
          </div>
        ))}
        {(error || lyrics.error || state?.error) && (
          <p className="media-note" role="alert">
            {error || lyrics.error || state?.error}
          </p>
        )}
      </Panel>
      <Panel title="Timing calibration" className="controls">
        <p className="media-note">
          Positive values advance lyrics. Negative values delay them. Global and
          track offsets add together.
        </p>
        <Range
          label="Global lyrics offset"
          min={-10000}
          max={10000}
          step={50}
          unit=" ms"
          value={global}
          onChange={setGlobal}
        />
        {hasTrack && (
          <div className="lyric-search">
            <label className="field">
              <span>Track lyrics offset · ms</span>
              <input
                type="number"
                step={1}
                min={-10000}
                max={10000}
                value={displayed}
                onChange={(event) =>
                  setOffset({
                    generation,
                    value: Number(event.currentTarget.value),
                  })
                }
              />
            </label>
            <button
              className="secondary"
              onClick={() => {
                void perform({ kind: "offset", milliseconds: displayed });
                setOffset(undefined);
              }}
            >
              Apply track offset
            </button>
          </div>
        )}
        <div className="visual-actions">
          <button className="secondary" onClick={() => setGlobal(0)}>
            Reset global offset
          </button>
          <button
            className="secondary"
            disabled={!hasTrack}
            onClick={() => {
              setOffset(undefined);
              void perform({ kind: "offset", milliseconds: 0 });
            }}
          >
            Reset track offset
          </button>
        </div>
      </Panel>
    </>
  );
}

export function LyricsDiagnostics({ state }: { state?: LyricsState }) {
  const facts = [
    ["Lyrics engine", statuses[state?.status ?? "noTrack"]],
    [
      "Provider",
      state?.provider === "lrclib"
        ? "LRCLIB"
        : state?.provider === "local"
          ? "Local lyrics"
          : "None",
    ],
    [
      "Match confidence",
      state?.confidence ||
        (state?.status === "review" ? "Manual review required" : "Unmatched"),
    ],
    ["Cache", state?.cache || "Idle"],
    ["Storage", state?.storage || "Unavailable"],
    ["Format", state?.format || "Unavailable"],
    [
      "Timing",
      state?.timing === "word"
        ? "Authentic word and line timing"
        : state?.timing === "line"
          ? "Line timing"
          : "Untimed",
    ],
    [
      "Global / track / file offset",
      `${state?.globalOffsetMs ?? 0} / ${state?.trackOffsetMs ?? 0} / ${state?.fileOffsetMs ?? 0} ms`,
    ],
    ["Last lyrics error", state?.error || "None reported"],
  ];
  return (
    <Panel title="Lyrics engine">
      <dl className="facts">
        {facts.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}
