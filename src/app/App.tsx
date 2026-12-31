import { useDesktop } from "./desktop/useDesktop";
import { Preferences, Welcome, Favourites, Quick } from "./desktop/Controls";
import { BackgroundControls } from "./background/Controls";
import { normalizeStage, updateStage } from "./lyrics-renderer/options";
import { label as styleLabel } from "./lyrics-renderer/fixture";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import {
  checkBackend,
  desktopWindow,
  getDesktopVersion,
  isDesktop,
  operatingSystem,
} from "../platform/desktop";
import { modules } from "./catalogue";
import {
  defaultSettings,
  motionModes,
  setModule,
  themes,
  type Settings,
} from "./settings";
import { configureLyrics } from "../platform/lyrics";
import { LyricsControls, LyricsDiagnostics } from "./LyricsControls";
import { LyricsPreview } from "./LiveLyrics";
import { useLyrics } from "./useLyrics";
import { wordFrequency } from "./lyricAppearance";
import { ArtworkStudio } from "./artwork/Studio";
import { LyricsStudio } from "./Studios";
import { Choices, Color, Panel, Range, Toggle } from "./ui";
import {
  MediaDiagnostics,
  NowPlaying,
  PalettePanel,
  PlayersPanel,
  SessionsPanel,
} from "./MediaPanels";
import { useMedia, type LiveMedia } from "./useMedia";
import {
  LightingOverlayControls,
  LyricsOverlayControls,
  PresentationControls,
  VisualSettingsPanel,
} from "./VisualControls";
import { useVisualController } from "./useVisual";
import type { VisualPreferences } from "./visualSettings";
import { LightingStudio } from "./lighting/Studio";
import { useSettings } from "./useSettings";
import { AudioPanel, useAudioConfig } from "./AudioPanel";

const pages = {
  Overview: {
    icon: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    description: "Playback and your visual modules in one place.",
  },
  "Lyrics Studio": {
    icon: "M3 6h18M3 12h13M3 18h8M19 15v6m-3-3h6",
    description: "Choose a lyric style and tune its appearance and timing.",
  },
  "Lighting Studio": {
    icon: "M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2M12 7a5 5 0 1 0 .01 0",
    description: "Set the color and response of your ambient lighting.",
  },
  "Artwork Studio": {
    icon: "M3 3h18v18H3zM3 17l6-6 4 4 3-3 5 5M15 7h1v1h-1z",
    description: "Choose how album artwork will appear.",
  },
  Settings: {
    icon: "M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z",
    description: "Personalize Lyricz and manage local preferences.",
  },
  Diagnostics: {
    icon: "M2 12h5l3-8 4 16 3-8h5",
    description: "Inspect the desktop connection and local settings.",
  },
} as const;

type Page = keyof typeof pages;
const directions = [
  "North",
  "South",
  "East",
  "West",
  "NorthEast",
  "NorthWest",
  "SouthEast",
  "SouthWest",
] as const;

export function App() {
  const desktop = isDesktop();
  const [page, setPage] = useState<Page>("Overview");
  const [collapsed, setCollapsed] = useState(false);
  const [connection, setConnection] = useState(
    desktop ? "Connecting" : "Browser preview",
  );
  const [version, setVersion] = useState(
    desktop ? "Checking…" : "Unavailable in browser preview",
  );
  const [error, setError] = useState("");
  const { settings, setSettings, update, restore, status, notice } =
    useSettings();

  const { media, error: mediaError } = useMedia(settings.players);
  const lyricState = useLyrics(page === "Lyrics Studio");
  useEffect(() => {
    if (!desktop) return;
    void configureLyrics({
      online: settings.lyricsOnline.enabled,
      contact: settings.lyricsOnline.contact,
      globalOffsetMs: settings.lyrics.offset,
      appearance: {
        ...settings.lyrics,
        frequency: wordFrequency(settings.lyrics),
        amount: settings.lyrics.amounts[settings.lyrics.style] ?? 60,
        reduced: settings.motion === "Reduced",
      },
    }).catch((cause) => setError(String(cause)));
  }, [desktop, settings.lyricsOnline, settings.lyrics, settings.motion]);
  const saveGeometry = useCallback(
    (change: (previous: VisualPreferences) => VisualPreferences) =>
      setSettings((current) => ({
        ...current,
        visual: change(current.visual),
      })),
    [setSettings],
  );
  const visualManager = useVisualController(
    settings.visual,
    settings.motion === "Reduced",
    saveGeometry,
    settings.scene.enabled && settings.scene.choice.source === "Transparent",
  );
  const ui = useDesktop(settings, setSettings, media?.snapshot, visualManager);
  const audioError = useAudioConfig(ui.render.audio, desktop);
  const visualEditor = {
    visual: settings.visual,
    change: (value: VisualPreferences) => update("visual", value),
    manager: visualManager,
  };

  const verifyBackend = useCallback(async () => {
    if (!desktop) return;
    try {
      await checkBackend();
      setConnection("Backend connected");
      setError("");
    } catch (cause) {
      setConnection("Backend unavailable");
      setError(String(cause));
    }
  }, [desktop]);

  useEffect(() => {
    if (!desktop) return;
    void verifyBackend();
    void getDesktopVersion().then(setVersion, (cause) =>
      setVersion(`Unavailable: ${String(cause)}`),
    );
  }, [desktop, verifyBackend]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${settings.scale}%`;
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.scale, settings.theme]);

  const visibleSettings = desktop
    ? {
        ...settings,
        enabled: {
          ...settings.enabled,
          Lighting: visualManager.view?.visibility.lighting ?? false,
        },
      }
    : settings;
  function toggle(module: (typeof modules)[number], enabled: boolean) {
    if (module === "Lighting" && desktop)
      void visualManager.action(enabled ? "showLighting" : "hideLighting");
    setSettings((current) => setModule(current, module, enabled));
  }

  function windowAction(action: () => Promise<void>) {
    void action().catch((cause) => setError(String(cause)));
  }

  return (
    <div
      className="shell"
      data-motion={settings.motion}
      style={{ "--accent": settings.accent } as CSSProperties}
    >
      <header className="titlebar">
        <div className="wordmark" data-tauri-drag-region>
          <span className="brand-mark" aria-hidden="true">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            >
              <path d="M5 7v10M10 4v16M15 8v9M20 6v7" />
            </svg>
          </span>{" "}
          Lyricz
        </div>
        <div className="drag-space" data-tauri-drag-region />
        {desktop && (
          <button
            className="emergency-hide"
            onClick={() => void visualManager.action("hideAll")}
          >
            Hide all visuals
          </button>
        )}
        {desktop && (
          <div className="window-actions">
            <button
              aria-label="Minimize window"
              onClick={() => windowAction(() => desktopWindow().minimize())}
            >
              −
            </button>
            <button
              aria-label="Maximize or restore window"
              onClick={() =>
                windowAction(() => desktopWindow().toggleMaximize())
              }
            >
              □
            </button>
            <button
              className="window-close"
              aria-label="Close window"
              onClick={() => windowAction(() => desktopWindow().close())}
            >
              ×
            </button>
          </div>
        )}
      </header>
      <div className={`workspace ${collapsed ? "collapsed" : ""}`}>
        <aside className="sidebar">
          <button
            className="sidebar-toggle"
            aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((current) => !current)}
          >
            <span aria-hidden="true">☰</span>
            <span className="nav-label">Workspace</span>
          </button>
          <nav aria-label="Main navigation">
            {(Object.keys(pages) as Page[]).map((item) => (
              <button
                key={item}
                title={item}
                aria-label={item}
                aria-current={item === page ? "page" : undefined}
                onClick={() => setPage(item)}
              >
                <span className="nav-icon" aria-hidden="true">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.65"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  >
                    <path d={pages[item].icon} />
                  </svg>
                </span>
                <span className="nav-label">{item}</span>
              </button>
            ))}
          </nav>
          <div className="sidebar-footer">
            <span
              className="status-dot"
              data-ready={connection === "Backend connected"}
            />
            <span className="nav-label">{connection}</span>
          </div>
        </aside>
        <main key={page} className="content">
          <div className="page">
            {!settings.desktop.onboarded && <Welcome ui={ui} />}
            {visualManager.view?.suppressed && (
              <button className="secondary" onClick={() => ui.run("restore")}>
                Automation suspended · resume
              </button>
            )}
            {ui.errors.length > 0 && (
              <small role="alert">Shortcut conflict · {ui.errors[0]}</small>
            )}
            <header className="page-heading">
              <h1>{page}</h1>
              <p>{pages[page].description}</p>
            </header>
            {!ui.hidden && page === "Overview" && (
              <>
                <NowPlaying media={media} />
                <Quick ui={ui} />
                <Overview
                  {...{
                    settings: visibleSettings,
                    toggle,
                    connection,
                    status,
                    media,
                  }}
                />
                {desktop && <PresentationControls {...visualEditor} />}
              </>
            )}
            {!ui.hidden && page === "Lyrics Studio" && (
              <>
                <Favourites ui={ui} index={0} />
                <LyricsStudio
                  preview={<LyricsPreview lyrics={lyricState} media={media} />}
                  value={settings.lyrics}
                  motion={settings.motion}
                  changeMotion={(motion) => update("motion", motion)}
                  change={(value) => update("lyrics", value)}
                />
                {desktop && (
                  <LyricsControls
                    lyrics={lyricState}
                    online={settings.lyricsOnline}
                    changeOnline={(value) => update("lyricsOnline", value)}
                    global={settings.lyrics.offset}
                    setGlobal={(offset) =>
                      update("lyrics", { ...settings.lyrics, offset })
                    }
                  />
                )}
                {desktop && <LyricsOverlayControls {...visualEditor} />}
              </>
            )}
            {!ui.hidden && page === "Lighting Studio" && (
              <>
                <Favourites ui={ui} index={1} />
                <LightingStudio
                  previewValue={ui.render.lighting}
                  settings={settings}
                  media={media}
                  change={(lighting) => update("lighting", lighting)}
                  visible={visibleSettings.enabled.Lighting}
                  toggle={(enabled) => toggle("Lighting", enabled)}
                  reset={() =>
                    setSettings((current) => ({
                      ...current,
                      lighting: defaultSettings().lighting,
                      visual: {
                        ...current.visual,
                        lightingMonitor: null,
                        gradient: defaultSettings().visual.gradient,
                      },
                    }))
                  }
                >
                  {visualManager.error && (
                    <p role="alert">{visualManager.error}</p>
                  )}
                  {desktop && <LightingOverlayControls {...visualEditor} />}
                </LightingStudio>
              </>
            )}
            {!ui.hidden && page === "Artwork Studio" && (
              <>
                <Favourites ui={ui} index={2} />
                <ArtworkStudio
                  previewValue={ui.render.artwork}
                  status={media?.snapshot.artworkStatus}
                  settings={settings}
                  id={media?.snapshot.artworkId ?? null}
                  value={settings.artwork}
                  change={(value) => update("artwork", value)}
                  enabled={settings.enabled.Artwork}
                  toggle={(value) => toggle("Artwork", value)}
                />
                {desktop && (
                  <BackgroundControls
                    {...visualEditor}
                    settings={visibleSettings}
                    toggle={toggle}
                    track={media?.snapshot.track}
                    save={(scene) => update("scene", scene)}
                  />
                )}
              </>
            )}
            {!ui.hidden && page === "Settings" && (
              <Preferences
                ui={ui}
                go={setPage}
                reset={() => {
                  if (desktop) void visualManager.action("hideAll");
                  updateStage(normalizeStage());
                  restore();
                }}
              >
                {desktop && (
                  <AudioPanel
                    value={settings.audio}
                    error={audioError}
                    change={(audio) => update("audio", audio)}
                  />
                )}
                <div className="studio-top">
                  <Panel title="Appearance" className="controls">
                    <div className="field">
                      <span>Theme</span>
                      <Choices
                        label="Theme"
                        values={themes}
                        value={settings.theme}
                        onChange={(value) => update("theme", value)}
                      />
                    </div>
                    <Color
                      label="Accent color"
                      value={settings.accent}
                      onChange={(value) => update("accent", value)}
                    />
                    <div className="field">
                      <span>Motion</span>
                      <Choices
                        label="Motion"
                        values={motionModes}
                        value={settings.motion}
                        onChange={(value) => update("motion", value)}
                      />
                    </div>
                    <Range
                      label="UI scale"
                      min={85}
                      max={125}
                      step={5}
                      value={settings.scale}
                      onChange={(value) => update("scale", value)}
                    />
                  </Panel>
                  <Panel title="Modules" className="controls">
                    {modules.map((module) => (
                      <Toggle
                        key={module}
                        label={`Enable ${module.toLowerCase()}`}
                        checked={visibleSettings.enabled[module]}
                        onChange={(value) => toggle(module, value)}
                      />
                    ))}
                  </Panel>
                </div>
                <PlayersPanel
                  media={media}
                  value={settings.players}
                  change={(players) => update("players", players)}
                />
                {desktop && <VisualSettingsPanel {...visualEditor} />}
              </Preferences>
            )}
            {!ui.hidden && page === "Diagnostics" && (
              <>
                {desktop && (
                  <AudioPanel value={settings.audio} error={audioError} />
                )}
                <Panel title="Application">
                  <dl className="facts">
                    <div>
                      <dt>Version</dt>
                      <dd>{version}</dd>
                    </div>
                    <div>
                      <dt>Operating system</dt>
                      <dd>{operatingSystem()}</dd>
                    </div>
                    <div>
                      <dt>Backend connection</dt>
                      <dd>{connection}</dd>
                    </div>
                    <div>
                      <dt>Settings persistence</dt>
                      <dd>{status}</dd>
                    </div>
                    <div>
                      <dt>Settings on startup</dt>
                      <dd>{notice}</dd>
                    </div>
                    <div>
                      <dt>Last connection or window error</dt>
                      <dd>{error || "None reported"}</dd>
                    </div>
                  </dl>
                  {desktop && (
                    <button
                      className="secondary"
                      onClick={() => void verifyBackend()}
                    >
                      Check connection
                    </button>
                  )}
                </Panel>
                <MediaDiagnostics media={media} error={mediaError} />
                <LyricsDiagnostics state={lyricState.state} />
                <SessionsPanel media={media} />
                {desktop && (
                  <Panel title="Visual windows">
                    <dl className="facts">
                      <div>
                        <dt>Displays</dt>
                        <dd>{visualManager.view?.displays.length ?? 0}</dd>
                      </div>
                      {visualManager.view?.displays.map((display) => (
                        <div key={display.id}>
                          <dt>
                            {display.name}
                            {display.primary ? " · primary" : ""}
                          </dt>
                          <dd>
                            {display.bounds.width} × {display.bounds.height} at
                            ({display.bounds.x}, {display.bounds.y}) ·{" "}
                            {Math.round(display.scale * 100)}% scale ·{" "}
                            {display.logicalWidth} × {display.logicalHeight} DIP
                          </dd>
                        </div>
                      ))}
                      <div>
                        <dt>Last visual error</dt>
                        <dd>{visualManager.error || "None reported"}</dd>
                      </div>
                    </dl>
                    <button
                      className="secondary"
                      onClick={() => void visualManager.refresh()}
                    >
                      Refresh displays
                    </button>
                  </Panel>
                )}
                <Panel title={`Lyricz · ${version} — Windows`}>
                  <dl className="facts">
                    {modules.map((module) => (
                      <div key={module}>
                        <dt>{module}</dt>
                        <dd>
                          {settings.enabled[module] ? "Enabled" : "Disabled"}
                        </dd>
                      </div>
                    ))}
                    <div>
                      <dt>System audio</dt>
                      <dd>
                        {settings.audio.enabled
                          ? "WASAPI loopback"
                          : "Disabled"}
                      </dd>
                    </div>
                    <div>
                      <dt>Live resource metrics</dt>
                      <dd>See Windows Task Manager</dd>
                    </div>
                  </dl>
                </Panel>
              </>
            )}
          </div>
        </main>
      </div>
      {desktop &&
        directions.map((direction) => (
          <div
            key={direction}
            className={`resize resize-${direction}`}
            aria-hidden="true"
            onMouseDown={(event) => {
              if (event.button === 0)
                windowAction(() =>
                  desktopWindow().startResizeDragging(direction),
                );
            }}
          />
        ))}
    </div>
  );
}

function Overview({
  settings,
  toggle,
  connection,
  status,
  media,
}: {
  settings: Settings;
  toggle: (module: (typeof modules)[number], enabled: boolean) => void;
  connection: string;
  status: string;
  media?: LiveMedia;
}) {
  const style = {
    Lyrics: styleLabel(settings.lyrics.style),
    Lighting: settings.lighting.effect,
    Artwork: settings.artwork.style,
  };
  const descriptions = {
    Lyrics: "Synchronized typography",
    Lighting: "Ambient effects",
    Artwork: "Album visualization",
  };
  const destinations = { Lyrics: "≋", Lighting: "✧", Artwork: "▧" };
  return (
    <>
      <div className="media-detail-grid">
        <SessionsPanel media={media} />
        <PalettePanel
          palette={media?.snapshot.palette}
          available={media?.snapshot.artworkId != null}
        />
      </div>
      <section className="module-section">
        <h2>Visual modules</h2>
        <div className="module-grid">
          {modules.map((module) => (
            <Panel key={module} className="module">
              <span className="module-icon" aria-hidden="true">
                {destinations[module]}
              </span>
              <Toggle
                label={module}
                checked={settings.enabled[module]}
                onChange={(value) => toggle(module, value)}
              />
              <p>{descriptions[module]}</p>
              <span className="style-label">{style[module]}</span>
            </Panel>
          ))}
        </div>
      </section>
      <Panel className="overview-status">
        <span
          className="status-dot"
          data-ready={connection === "Backend connected"}
        />
        <strong>{connection}</strong>
        <span>{status}</span>
      </Panel>
    </>
  );
}
