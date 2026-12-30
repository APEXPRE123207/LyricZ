import {
  useState,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  type Dispatch,
  type SetStateAction,
} from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { isDesktop } from "../../platform/desktop";
import { controlMedia, type MediaSnapshot } from "../../platform/media";
import { actVisual, type VisualAction } from "../../platform/visual";
import type { VisualController } from "../useVisual";
import { type Settings, validateSettings, encodeSettings } from "../settings";
import {
  applyPreset,
  effective,
  parsePreset,
  starters,
  type Preset,
} from "./presets";
import { commands, groups, cycle, playbackActions } from "./preferences";
export const libraryKey = "lyricz.presets.v1";
export const renderKey = "lyricz.render.v1";
export const native = (id: string) => invoke("desktop_action", { id });
function library() {
  try {
    const text = localStorage.getItem(libraryKey);
    if (!text) return starters();
    const a = JSON.parse(text);
    if (!Array.isArray(a)) throw Error();
    return a.slice(0, 64).map((p) => parsePreset(p));
  } catch {
    return starters();
  }
}
export function useDesktop(
  s: Settings,
  set: Dispatch<SetStateAction<Settings>>,
  m: MediaSnapshot | undefined,
  manager: VisualController,
) {
  const [presets, save] = useState(library);
  const [errors, report] = useState<string[]>([]),
    [status, note] = useState("");
  const [startup, registered] = useState(false),
    [battery, power] = useState(false),
    [login, launch] = useState<boolean>();
  const [hidden, hide] = useState(false);
  const d = s.desktop,
    view = manager.view,
    vis = view?.visibility,
    playing = m?.playback === "playing",
    paused = m?.playback === "paused",
    missing = m?.active == null;
  const render = useMemo(
    () => effective(s, battery, paused),
    [s, battery, paused],
  );
  const setD = (patch: Partial<typeof d>) =>
    set((old) => ({ ...old, desktop: { ...old.desktop, ...patch } }));
  function problem(e: unknown) {
    note(String(e));
  }
  function startupChange(change?: boolean) {
    if (isDesktop())
      void invoke<[boolean, boolean, boolean]>("desktop_startup", {
        change,
      }).then(
        ([on, start, b]) => {
          registered(on);
          launch(start);
          power(b);
          if (change !== undefined)
            note(on ? "Sign-in launch registered" : "Sign-in launch disabled");
        },
        (e) => {
          launch(false);
          problem(e);
        },
      );
  }
  const inspectStartup = useEffectEvent(() => startupChange());
  useEffect(() => {
    inspectStartup();
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(libraryKey, JSON.stringify(presets));
    } catch (e) {
      queueMicrotask(() => problem(e));
    }
  }, [presets]);
  useEffect(() => {
    try {
      localStorage.setItem(renderKey, encodeSettings(render));
    } catch (e) {
      queueMicrotask(() => problem(e));
    }
  }, [render]);
  const keys = JSON.stringify(commands.map((k) => [k, d.keys[k]]));
  useEffect(() => {
    if (!isDesktop()) return;
    let current = true;
    void invoke<string[]>("desktop_keys", { keys: JSON.parse(keys) }).then(
      (x) => {
        if (current) report(x);
      },
      problem,
    );
    return () => {
      current = false;
    };
  }, [keys]);
  const selected = [s.lyrics.style, s.lighting.effect, s.artwork.style];
  const entries = [...d.favourites, presets.map((p) => p.name)];
  const controls = m?.controls;
  const play = controls?.toggle ? "toggle" : playing ? "pause" : "play";
  const tray = JSON.stringify({
    title: m?.track?.title
      ? [m.track.title, m.track.artist].filter(Boolean).join(" — ")
      : "Nothing playing",
    playing,
    controls: [!!controls?.previous, !!controls?.[play], !!controls?.next],
    lyrics: !!vis?.lyrics,
    lighting: !!vis?.lighting,
    background: s.scene.enabled,
    immersive: !!vis?.presentation && view?.config.mode !== "minimal",
    blocked: !!view?.suppressed,
    groups: entries,
    selected,
    close: d.close,
    click: [d.single, d.double],
    awake: d.awake,
  });
  useEffect(() => {
    if (isDesktop())
      void invoke("desktop_sync", { tray: JSON.parse(tray) }).catch(problem);
  }, [tray]);
  function select(i: number, name: string) {
    if (!groups[i]?.some((n) => n === name)) return;
    set((old) =>
      validateSettings({
        ...old,
        ...(i === 0
          ? { lyrics: { ...old.lyrics, style: name } }
          : i === 1
            ? { lighting: { ...old.lighting, effect: name } }
            : { artwork: { ...old.artwork, style: name } }),
      }),
    );
  }
  function apply(p: Preset) {
    const next = applyPreset(s, p);
    set(next);
    if (isDesktop()) {
      if (next.scene.choice.source === "Transparent")
        void actVisual(
          "ambientDesktop",
          { ...next.visual, reduced: next.motion === "Reduced" },
          [
            next.visual.ambientLyrics && next.enabled.Lyrics,
            next.enabled.Lighting,
          ],
        ).catch(problem);
      else {
        if (next.enabled.Lighting !== !!vis?.lighting)
          void actVisual(
            next.enabled.Lighting ? "showLighting" : "hideLighting",
          ).catch(problem);
        if (vis?.lyrics && !next.enabled.Lyrics)
          void actVisual("hideLyrics").catch(problem);
      }
    }
    note("Applied " + p.name);
  }
  function run(id: string) {
    if (id.startsWith("pick:")) {
      const [, i, j] = id.split(":").map(Number);
      if (i === 3) {
        if (presets[j]) apply(presets[j]);
      } else select(i, entries[i]?.[j]);
      return;
    }
    if (id.startsWith("cycle")) {
      const i = ["cycleLyrics", "cycleLighting", "cycleArtwork"].indexOf(id);
      if (i >= 0)
        select(
          i,
          cycle(entries[i].length ? entries[i] : groups[i], selected[i]),
        );
      return;
    }
    if (id === "restore") {
      void manager.action("resume");
      return;
    }
    if (id === "lighting" || id === "lyrics") {
      const lyrics = id === "lyrics",
        on = !vis?.[id];
      set((old) => ({
        ...old,
        enabled: { ...old.enabled, [lyrics ? "Lyrics" : "Lighting"]: on },
      }));
      void manager.action(
        lyrics
          ? on
            ? "showLyrics"
            : "hideLyrics"
          : on
            ? "showLighting"
            : "hideLighting",
      );
      return;
    }
    if (id === "background") {
      set((old) => ({
        ...old,
        scene: { ...old.scene, enabled: !old.scene.enabled },
      }));
      return;
    }
    if (id === "mini" || id === "immersive") {
      if (
        id === "immersive" &&
        vis?.presentation &&
        view?.config.mode !== "minimal"
      ) {
        void manager.action("exitPresentation");
        return;
      }
      const visual = {
        ...s.visual,
        mode:
          id === "mini"
            ? ("minimal" as const)
            : s.visual.mode === "minimal"
              ? ("lyrics" as const)
              : s.visual.mode,
        fullscreen: id !== "mini" && s.visual.fullscreen,
      };
      if (
        id === "immersive" &&
        s.scene.enabled &&
        s.scene.choice.source === "Transparent"
      ) {
        void manager.action("ambientDesktop");
        return;
      }
      set({ ...s, visual });
      void actVisual("openPresentation", {
        ...visual,
        reduced: s.motion === "Reduced",
      }).catch(problem);
      return;
    }
    if (
      (id === "previous" || id === "next" || id === "play") &&
      m?.active != null
    ) {
      const action = id === "play" ? play : id;
      if (m.controls[action])
        void controlMedia(m.active, m.generation, action).catch(problem);
    }
  }
  const dispatch = useEffectEvent(run);
  useEffect(() => {
    if (!isDesktop()) return;
    const handlers = [
      listen<string>("desktop-action", (e) => dispatch(e.payload)),
      listen<boolean>("desktop-battery", (e) => power(e.payload)),
      listen<boolean>("studio-minimized", (e) => hide(e.payload)),
    ];
    return () => handlers.forEach((h) => void h.then((stop) => stop()));
  }, []);
  const hiddenOnce = useRef(false),
    restored = useRef(false);
  const auto = useEffectEvent((action: string) => {
    if (isDesktop())
      void actVisual(action as VisualAction, undefined, undefined, true).catch(
        problem,
      );
  });
  const start = useEffectEvent(() => {
    if (!login || !view) return;
    if (view.suppressed) {
      restored.current = true;
      return;
    }
    if (!hiddenOnce.current) {
      hiddenOnce.current = true;
      if (d.startHidden) void native("tray").catch(problem);
    }
    if (restored.current || (d.waitForMusic && !playing)) return;
    restored.current = true;

    if (d.restore) {
      if (s.enabled.Lyrics) auto("showLyrics");
      if (s.enabled.Lighting) auto("showLighting");
    }
    if (d.restorePresentation && s.scene.choice.source !== "Transparent")
      void actVisual(
        "openPresentation",
        {
          ...s.visual,
          fullscreen: d.allowFullscreen && s.visual.fullscreen,
          reduced: s.motion === "Reduced",
        },
        undefined,
        true,
      ).catch(problem);
  });
  const ready = !!view;
  useEffect(() => {
    start();
  }, [login, ready, playing]);
  const edge = useEffectEvent(() => {
    if (!m || !view) return;
    for (const action of playbackActions(d, playing, missing, view.suppressed, [
      s.enabled.Lyrics,
      s.enabled.Lighting,
    ]))
      auto(action);
  });
  const hasMedia = !!m,
    stopped = m?.playback === "stopped";
  useEffect(() => {
    if (playing || missing || stopped) edge();
  }, [playing, missing, stopped, ready, hasMedia]);
  useEffect(() => {
    if (
      !d.timeout ||
      playing ||
      (missing && d.missing !== "Use inactivity timer")
    )
      return;
    const timer = setTimeout(() => auto("hideAll"), d.timeout * 60000);
    return () => clearTimeout(timer);
  }, [d.timeout, d.missing, playing, missing]);
  return {
    s,
    set,
    d,
    setD,
    render,
    presets,
    save,
    apply,
    select,
    selected,
    run,
    errors,
    status,
    note,
    startup,
    startupChange,
    battery,
    hidden,
    manager,
  };
}
export type Desktop = ReturnType<typeof useDesktop>;
