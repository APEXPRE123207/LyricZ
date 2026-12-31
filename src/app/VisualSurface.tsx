import { renderKey, native } from "./desktop/useDesktop";
import { Backdrop } from "./background/Backdrop";
import { coverPlacement, resolve } from "./background/model";
import { playbackPosition } from "./playbackClock";
import { pendingCover } from "./artwork/model";
import { Light } from "./lighting/Light";
import { decodeSettings, settingsKey } from "./settings";
import { useStageOptions } from "./lyrics-renderer/options";
import { NightSky } from "./lyrics-renderer/NightSky";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Artwork } from "./artwork/Artwork";
import {
  actVisual,
  type VisualAction,
  type VisualConfig,
} from "../platform/visual";
import { AlbumArt, PlaybackTransport } from "./MediaPanels";
import { useMedia, type LiveMedia } from "./useMedia";
import { useLyrics } from "./useLyrics";
import { LyricsPreview } from "./LiveLyrics";
import { useVisualView } from "./useVisual";

export type SurfaceRole =
  "presentation" | "lyrics-overlay" | "lighting-overlay";
function useSurfaceSettings() {
  const [settings, set] = useState(
    () =>
      decodeSettings(
        localStorage.getItem(renderKey) ?? localStorage.getItem(settingsKey),
      ).settings,
  );
  useEffect(() => {
    function changed(e: StorageEvent) {
      if (e.key === renderKey) set(decodeSettings(e.newValue).settings);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  return settings;
}
function Clock({
  showTime,
  showDate,
}: {
  showTime: boolean;
  showDate: boolean;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="visual-clock">
      {showTime && (
        <time>
          {now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
        </time>
      )}
      {showDate && (
        <span>
          {now.toLocaleDateString([], {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </span>
      )}
    </div>
  );
}

function SynchronizedLyrics({
  media,
  compact,
}: {
  media?: LiveMedia;
  compact?: boolean;
}) {
  const lyrics = useLyrics();
  return <LyricsPreview lyrics={lyrics} media={media} compact={compact} />;
}

function Progress({ media }: { media: LiveMedia }) {
  const ref = useRef<HTMLProgressElement>(null);
  useEffect(() => {
    const { clock, playback } = media.snapshot;
    const tick = () => {
      if (ref.current)
        ref.current.value = playbackPosition(
          clock,
          playback,
          performance.now() - media.receivedAt,
        );
    };
    tick();
    if (playback === "playing") {
      const id = setInterval(tick, 400);
      return () => clearInterval(id);
    }
  }, [media]);
  return media.snapshot.clock.durationMs ? (
    <progress
      aria-label="Playback progress"
      ref={ref}
      max={media.snapshot.clock.durationMs}
      className="scene-progress"
    />
  ) : null;
}
function Presentation({
  config,
  fullscreen,
  inlineLighting,
  act,
}: {
  config: VisualConfig;
  fullscreen: boolean;
  inlineLighting: boolean;
  act: (action: VisualAction) => void;
}) {
  const { media } = useMedia();
  const snapshot = media?.snapshot;
  const artId = snapshot?.artworkId ?? null;
  const settings = useSurfaceSettings();
  const useBackdrop = settings.scene.enabled && config.mode !== "minimal";
  const source = useBackdrop
    ? resolve(settings.scene, snapshot?.track).source
    : undefined;
  const sky =
    config.mode === "lyrics" &&
    settings.enabled.Lyrics &&
    settings.lyrics.style === "Constellation";
  const placement = coverPlacement(
    config.mode,
    source,
    settings.enabled.Artwork,
  );
  const standalone = placement === "foreground";
  const v = settings.artwork;
  const cover = settings.enabled.Artwork && (
    <div
      className={
        "art-frame art-" +
        (config.mode === "minimal" ? "fill" : config.background.fit)
      }
      style={{
        opacity: v.opacity / 100,
        transform: "scale(" + v.scale / 100 + ")",
        borderRadius: standalone ? v.radius : 0,
        overflow: "hidden",
      }}
    >
      <Artwork
        value={v}
        id={artId}
        pending={pendingCover(snapshot?.artworkStatus)}
        audio={settings.audio.enabled && settings.audio.mode === "system"}
        reduced={config.reduced || settings.motion === "Reduced"}
      />
    </div>
  );
  const [visible, setVisible] = useState(true);
  const timer = useRef<number | undefined>(undefined);
  const dock = useRef<HTMLDivElement>(null);

  const wake = useCallback(() => {
    clearTimeout(timer.current);
    setVisible(true);
    timer.current = window.setTimeout(() => {
      if (!dock.current?.contains(document.activeElement)) setVisible(false);
    }, 3600);
  }, []);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        act("escapePresentation");
      } else wake();
    };
    window.addEventListener("keydown", key);
    wake();
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener("keydown", key);
    };
  }, [act, wake]);

  const options = useStageOptions();
  let title =
    options.offline && config.mode === "lyrics" && snapshot?.active == null
      ? "Paper Harbour · Studio demo"
      : "Nothing playing";
  if (snapshot?.track?.title) title = snapshot.track.title;
  if (config.mode === "minimal" && !fullscreen) {
    return (
      <main
        className="mini-player"
        data-compact={settings.desktop.compact}
        data-show={visible || !settings.desktop.autoHide}
        onPointerMove={wake}
      >
        <header data-tauri-drag-region>
          Lyricz　 ·　 Minimal Player
          <button
            onClick={() => act("exitPresentation")}
            aria-label="Close player"
          >
            ×
          </button>
        </header>
        <div className="mini-body">
          <div className="minimal-cover">{cover}</div>
          <div className="mini-title">
            <strong>{title}</strong>
            <span>{snapshot?.track?.artist}</span>
          </div>
        </div>
        <div className="mini-bar">
          {media && (
            <PlaybackTransport media={media} seek={settings.desktop.seek} />
          )}
          <div className="desk-row">
            {(["lyrics", "lighting", "open"] as const).map((id, i) => (
              <button key={id} onClick={() => void native(id)}>
                {["Lyrics", "Lighting", "Control Centre"][i]}
              </button>
            ))}
          </div>
        </div>
      </main>
    );
  }
  const backgroundStyle = {
    "--cover-blur": `${config.background.blur}px`,
    "--cover-saturation": `${config.background.saturation}%`,
    "--cover-opacity": config.background.opacity / 100,
    "--cover-dim": config.background.dim / 100,
    "--art-glow": snapshot?.palette.accent ?? "#7760bb",
  } as CSSProperties;

  return (
    <main
      className={`presentation mode-${config.mode}`}
      data-cover={placement}
      data-sky={sky}
      data-gradient={source === "Album gradient"}
      data-reduced={
        config.reduced ||
        settings.motion === "Reduced" ||
        v.reduced ||
        settings.scene.reduced
      }
      onPointerMove={wake}
      data-awake={visible}
      style={
        {
          ...backgroundStyle,
          "--safe": settings.scene.margin + "vw",
          "--offset": settings.scene.vertical - 50 + "vh",
        } as CSSProperties
      }
    >
      {sky && (
        <NightSky density={settings.lyrics.amounts.Constellation ?? 60} />
      )}
      {useBackdrop && (
        <Backdrop
          settings={settings}
          snapshot={snapshot}
          appearance={config.background}
          foregroundCover={standalone}
          reduced={config.reduced || settings.motion === "Reduced"}
        />
      )}
      {settings.scene.smallCover &&
        artId != null &&
        config.mode !== "minimal" && (
          <div className="mini-album">
            <AlbumArt id={artId} />
          </div>
        )}
      {settings.scene.progress && media && <Progress media={media} />}
      <header className="presentation-header">
        <span>
          {config.mode === "lyrics"
            ? "Immersive Lyrics"
            : config.mode === "artwork"
              ? "Immersive Artwork"
              : "Minimal Player"}
        </span>
        <button
          type="button"
          className="presentation-exit"
          onClick={() => act("exitPresentation")}
        >
          Exit presentation
        </button>
      </header>
      {(config.clock || config.date) && (
        <Clock showTime={config.clock} showDate={config.date} />
      )}
      {config.mode === "minimal" && (
        <div className="minimal-cover" aria-label="Album artwork" role="img">
          {cover}
        </div>
      )}
      {standalone && (
        <div className="standalone-cover" role="img" aria-label="Album artwork">
          {cover}
        </div>
      )}
      {settings.enabled.Lyrics && config.mode === "lyrics" && (
        <SynchronizedLyrics media={media} />
      )}

      {config.track && (
        <footer className="presentation-track">
          <strong>{title}</strong>
          {snapshot?.track?.artist && <span>{snapshot.track.artist}</span>}
        </footer>
      )}
      {config.controls && media && media.snapshot.active !== null && (
        <div
          className="presentation-dock"
          data-visible={visible}
          inert={!visible}
          ref={dock}
          onFocus={wake}
          onBlur={wake}
        >
          <PlaybackTransport
            key={media.snapshot.generation}
            media={media}
            compact
          />
        </div>
      )}
      {fullscreen && (
        <span className="presentation-key">Esc exits fullscreen</span>
      )}
      {inlineLighting && (
        <Light
          settings={settings.lighting}
          edges={config.gradient.edges}
          reduced={config.reduced || settings.motion === "Reduced"}
          playback={snapshot?.active != null ? snapshot.playback : "missing"}
          album={artId != null ? snapshot?.palette.stops : undefined}
          audio={settings.audio.enabled && settings.audio.mode === "system"}
        />
      )}
    </main>
  );
}

function FloatingLyrics({
  config,
  editing,
  act,
}: {
  config: VisualConfig;
  editing: boolean;
  act: (action: VisualAction) => void;
}) {
  const { media } = useMedia();
  useEffect(() => {
    if (!editing) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        act("cancelLyrics");
      }
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [editing, act]);

  return (
    <main
      className={`floating-lyrics${editing ? " editing" : ""}`}
      data-reduced={config.reduced}
    >
      {editing && (
        <header className="lyrics-edit-bar" data-tauri-drag-region>
          Drag to move · resize from an edge
        </header>
      )}
      <div
        className="floating-text"
        style={{ opacity: config.lyricsOpacity / 100 }}
      >
        <SynchronizedLyrics media={media} compact />
      </div>
      {editing && (
        <footer className="lyrics-edit-actions">
          <button type="button" onClick={() => act("cancelLyrics")}>
            Cancel
          </button>
          <button type="button" onClick={() => act("saveLyrics")}>
            Save position
          </button>
        </footer>
      )}
    </main>
  );
}

function EdgeLighting({ config }: { config: VisualConfig }) {
  const { media } = useMedia();
  const snapshot = media?.snapshot;
  const settings = useSurfaceSettings();
  return (
    <Light
      settings={settings.lighting}
      edges={config.gradient.edges}
      reduced={config.reduced}
      playback={snapshot?.active != null ? snapshot.playback : "missing"}
      album={snapshot?.artworkId != null ? snapshot.palette.stops : undefined}
      audio={settings.audio.enabled && settings.audio.mode === "system"}
    />
  );
}

export function VisualSurface({ role }: { role: SurfaceRole }) {
  const { view, error, setError, ingest } = useVisualView();
  const act = useCallback(
    (action: VisualAction) => {
      void actVisual(action).then(ingest, (error) => setError(String(error)));
    },
    [ingest, setError],
  );
  useEffect(() => {
    function emergency(event: KeyboardEvent) {
      if (
        event.ctrlKey &&
        event.altKey &&
        event.shiftKey &&
        event.code === "KeyH"
      ) {
        event.preventDefault();
        act("hideAll");
      }
    }
    window.addEventListener("keydown", emergency);
    return () => window.removeEventListener("keydown", emergency);
  }, [act]);
  if (!view) return error ? <p className="visual-error">{error}</p> : null;
  if (role === "lighting-overlay") return <EdgeLighting config={view.config} />;
  if (role === "lyrics-overlay")
    return (
      <FloatingLyrics
        config={view.config}
        editing={view.visibility.editing}
        act={act}
      />
    );
  return (
    <Presentation
      config={view.config}
      fullscreen={view.fullscreen}
      inlineLighting={view.inlineLighting}
      act={act}
    />
  );
}
