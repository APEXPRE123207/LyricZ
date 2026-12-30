import { useEffect, useState, type CSSProperties } from "react";
import { isDesktop } from "../platform/desktop";
import {
  controlMedia,
  getArtwork,
  type MediaAction,
  type Palette,
  type PlayerPreferences,
} from "../platform/media";
import { playbackPosition } from "./playbackClock";
import { Cover, Panel, Toggle } from "./ui";
import type { LiveMedia } from "./useMedia";

function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function AlbumArt({ id }: { id?: number }) {
  const [artwork, setArtwork] = useState<{ id: number; url: string }>();
  useEffect(() => {
    if (id === undefined) return;
    let cancelled = false;
    let url: string | undefined;
    void getArtwork(id)
      .then((bytes) => {
        if (cancelled) return;
        url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
        setArtwork({ id, url });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id]);
  return artwork && artwork.id === id ? (
    <img className="album-image" src={artwork.url} alt="Album artwork" />
  ) : (
    <Cover />
  );
}

function PlaybackBar({
  seekAllowed,
  media,
  busy,
  send,
}: {
  media: LiveMedia;
  busy: boolean;
  seekAllowed: boolean;
  send: (action: MediaAction, position?: number) => void;
}) {
  const { clock, playback, controls, generation } = media.snapshot;
  const [now, setNow] = useState(() => performance.now());
  const [draft, setDraft] = useState<{
    generation: number;
    position: number;
  }>();
  useEffect(() => {
    if (playback !== "playing" || !clock.valid) return;
    const interval = window.setInterval(() => setNow(performance.now()), 250);
    return () => window.clearInterval(interval);
  }, [playback, clock.valid]);
  if (!clock.valid)
    return <p className="media-note">Playback timeline unavailable</p>;
  const position =
    draft?.generation === generation
      ? draft.position
      : playbackPosition(clock, playback, now - media.receivedAt);
  const limit = clock.durationMs;
  function seek(value: number) {
    setDraft(undefined);
    send("seek", value);
  }
  return (
    <div className="playback">
      {seekAllowed && controls.seek ? (
        <input
          type="range"
          aria-label="Seek playback"
          aria-valuetext={formatTime(position)}
          min={clock.seekMinMs}
          max={clock.seekMaxMs}
          step="any"
          value={Math.min(Math.max(position, clock.seekMinMs), clock.seekMaxMs)}
          disabled={busy}
          onChange={(event) =>
            setDraft({
              generation,
              position: event.currentTarget.valueAsNumber,
            })
          }
          onPointerUp={(event) => {
            if (event.button === 0) seek(event.currentTarget.valueAsNumber);
          }}
          onPointerCancel={() => setDraft(undefined)}
          onBlur={() => setDraft(undefined)}
          onKeyUp={(event) => {
            if (
              [
                "ArrowLeft",
                "ArrowRight",
                "ArrowUp",
                "ArrowDown",
                "Home",
                "End",
                "PageUp",
                "PageDown",
              ].includes(event.key)
            )
              seek(event.currentTarget.valueAsNumber);
          }}
        />
      ) : (
        limit !== null && (
          <progress
            aria-label="Playback progress"
            value={position}
            max={limit}
          />
        )
      )}
      <div className="time">
        <span>{formatTime(position)}</span>
        <span>{limit === null ? "Unknown duration" : formatTime(limit)}</span>
      </div>
    </div>
  );
}

export function PlaybackTransport({
  media,
  compact = false,
  seek = true,
}: {
  media: LiveMedia;
  compact?: boolean;
  seek?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const state = media.snapshot;
  function send(action: MediaAction, position?: number) {
    if (busy || !state || state.active === null) return;
    setBusy(true);
    setError("");
    void controlMedia(state.active, state.generation, action, position)
      .catch((error: unknown) => setError(String(error)))
      .finally(() => setBusy(false));
  }
  const command = (action: MediaAction, label: string, icon: string) => (
    <button
      type="button"
      disabled={busy || !state?.controls[action]}
      aria-label={label}
      title={label}
      onClick={() => send(action)}
    >
      {icon}
    </button>
  );
  return (
    <>
      {!compact && (
        <PlaybackBar
          seekAllowed={seek}
          key={state.generation}
          media={media}
          busy={busy}
          send={send}
        />
      )}
      <div
        className="play-controls"
        key={state.generation}
        aria-label="Playback controls"
      >
        {command("previous", "Previous track", "⏮")}
        {compact && state.controls.toggle ? (
          command(
            "toggle",
            state.playback === "playing" ? "Pause" : "Play",
            state.playback === "playing" ? "Ⅱ" : "▶",
          )
        ) : (
          <>
            {command("play", "Play", "▶")}
            {command("pause", "Pause", "Ⅱ")}
            {!compact && command("toggle", "Toggle play or pause", "⏯")}
          </>
        )}
        {command("next", "Next track", "⏭")}
      </div>
      {error && (
        <p role="alert" className="media-note">
          {error}
        </p>
      )}
    </>
  );
}

export function NowPlaying({ media }: { media?: LiveMedia }) {
  const state = media?.snapshot;
  const active = state?.sessions.find((session) => session.id === state.active);
  const track = state?.track;
  return (
    <Panel className="now-playing">
      <AlbumArt id={state?.artworkId ?? undefined} />
      <div className="track">
        <div className="track-heading">
          <h2>Now playing</h2>
          {active && (
            <span className="tag">
              {active.player} · {state?.playback}
            </span>
          )}
        </div>
        {active ? (
          <>
            <div className="track-title">
              {track?.title || "Track title unavailable"}
            </div>
            <p>
              {[track?.artist, track?.album].filter(Boolean).join(" · ") ||
                "Artist and album unavailable"}
            </p>
            {media && (
              <PlaybackTransport key={state?.generation} media={media} />
            )}
          </>
        ) : (
          <p>
            {!isDesktop()
              ? "Media sessions are available in the Windows desktop app."
              : state?.connected
                ? state.sessions.length
                  ? "No sessions match your player preferences."
                  : "Start playback in a compatible Windows player."
                : state?.error
                  ? "Windows media sessions are unavailable. See Diagnostics."
                  : "Connecting to Windows media sessions…"}
          </p>
        )}
      </div>
    </Panel>
  );
}

export function SessionsPanel({ media }: { media?: LiveMedia }) {
  const state = media?.snapshot;
  return (
    <Panel title="Media sessions">
      {state?.sessions.length ? (
        <dl className="facts">
          {state.sessions.map((session) => (
            <div key={session.id}>
              <dt title={session.playerId}>{session.player}</dt>
              <dd>
                {session.state}
                {state.active === session.id && " · Active"}
                {state.windowsCurrent === session.id && " · Windows current"}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="media-note">No media sessions detected.</p>
      )}
    </Panel>
  );
}

export function PalettePanel({
  palette,
  available,
}: {
  palette?: Palette;
  available: boolean;
}) {
  if (!palette) return null;
  const swatches = [
    ["Dominant", palette.dominant],
    ["Secondary", palette.secondary],
    ["Accent", palette.accent],
    ["Background", palette.background],
    ["Foreground", palette.foreground],
  ];
  return (
    <Panel title={available ? "Album palette" : "Fallback palette"}>
      <div
        className="palette-preview"
        style={{
          background: `linear-gradient(110deg, ${palette.stops.join(",")})`,
        }}
      />
      <div className="swatches">
        {swatches.map(([name, color]) => (
          <div key={name}>
            <span style={{ "--swatch": color } as CSSProperties} />
            {name}
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function PlayersPanel({
  media,
  value,
  change,
}: {
  media?: LiveMedia;
  value: PlayerPreferences;
  change: (value: PlayerPreferences) => void;
}) {
  const players = new Map(
    media?.snapshot.sessions.map((session) => [
      session.playerId,
      session.player,
    ]),
  );
  for (const id of [
    ...value.whitelist,
    ...(value.preferred ? [value.preferred] : []),
  ]) {
    if (!players.has(id)) players.set(id, `${id} (offline)`);
  }
  return (
    <Panel title="Music players" className="controls">
      <label className="field">
        <span>Preferred player</span>
        <select
          value={value.preferred ?? ""}
          onChange={(event) =>
            change({ ...value, preferred: event.currentTarget.value || null })
          }
        >
          <option value="">Automatic</option>
          {[...players].map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <p className="media-note">
        Select allowed players to restrict playback control. An empty list
        allows all players.
      </p>
      {[...players].map(([id, name]) => (
        <Toggle
          key={id}
          label={`Allow only listed players · ${name}`}
          checked={value.whitelist.includes(id)}
          onChange={(allowed) =>
            change({
              ...value,
              whitelist: allowed
                ? [...value.whitelist, id]
                : value.whitelist.filter((current) => current !== id),
            })
          }
        />
      ))}
    </Panel>
  );
}

export function MediaDiagnostics({
  media,
  error,
}: {
  media?: LiveMedia;
  error: string;
}) {
  const state = media?.snapshot;
  const active = state?.sessions.find((session) => session.id === state.active);
  const facts = [
    [
      "Windows media",
      state?.connected
        ? "GSMTC connected"
        : !isDesktop()
          ? "Desktop only"
          : state?.error
            ? "Unavailable"
            : "Connecting",
    ],
    ["Available sessions", String(state?.sessions.length ?? 0)],
    ["Active player", active?.player ?? "None"],
    ["Playback state", state?.playback ?? "Unknown"],
    [
      "Timeline sync",
      state?.clock.valid
        ? "Native anchor with local monotonic clock"
        : "Awaiting timeline",
    ],
    ["Album artwork", state?.artworkStatus || "Awaiting artwork"],
    [
      "Palette",
      state?.artworkId ? "Extracted from album artwork" : "Fallback palette",
    ],
    ["Last media error", error || state?.error || "None reported"],
  ];
  return (
    <Panel title="Windows media engine">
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
