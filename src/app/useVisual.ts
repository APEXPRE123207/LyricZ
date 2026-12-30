import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isDesktop } from "../platform/desktop";
import {
  actVisual,
  configureVisuals,
  listenVisuals,
  readVisuals,
  type VisualAction,
  type VisualView,
} from "../platform/visual";
import type { VisualPreferences } from "./visualSettings";

export function useVisualView() {
  const [view, setView] = useState<VisualView>();
  const [error, setError] = useState("");
  const ingest = useCallback(
    (next: VisualView) =>
      setView((current) =>
        !current || next.revision >= current.revision ? next : current,
      ),
    [],
  );
  const refresh = useCallback(async () => {
    if (!isDesktop()) return;
    try {
      ingest(await readVisuals());
    } catch (error) {
      setError(String(error));
    }
  }, [ingest]);
  useEffect(() => {
    if (!isDesktop()) return;
    let disposed = false;
    const subscription = listenVisuals((next) => {
      if (!disposed) ingest(next);
    });
    void subscription.then(refresh).catch((error) => {
      if (!disposed) setError(String(error));
    });
    window.addEventListener("focus", refresh);
    return () => {
      disposed = true;
      window.removeEventListener("focus", refresh);
      void subscription.then((unlisten) => unlisten()).catch(() => undefined);
    };
  }, [ingest, refresh]);
  return { view, error, setError, ingest, refresh };
}

export function useVisualController(
  preferences: VisualPreferences,
  reduced: boolean,
  save: (update: (previous: VisualPreferences) => VisualPreferences) => void,
  transparent = false,
) {
  const { view, error, setError, ingest, refresh } = useVisualView();
  const config = useMemo(() => {
    const { ambientLyrics, ambientLighting, ...config } = preferences;
    return {
      config: { ...config, reduced },
      ambient: [ambientLyrics, ambientLighting] as [boolean, boolean],
    };
  }, [preferences, reduced]);
  const saveRevision = useRef(0);
  useEffect(() => {
    if (!isDesktop()) return;
    void configureVisuals(config.config).then(ingest, (error) =>
      setError(String(error)),
    );
  }, [config, ingest, setError]);
  useEffect(() => {
    if (view && view.saveRevision > saveRevision.current) {
      saveRevision.current = view.saveRevision;
      save((value) => ({
        ...value,
        mini: view.config.mini,
        presentationMonitor: view.config.presentationMonitor,
        lyricsGeometry: view.config.lyricsGeometry,
        lyricsMonitor: view.config.lyricsMonitor,
      }));
    }
  }, [view, save]);
  const action = useCallback(
    async (action: VisualAction) => {
      if (!isDesktop()) return;
      setError("");
      try {
        ingest(
          await actVisual(
            transparent && action === "openPresentation"
              ? "ambientDesktop"
              : action,
            config.config,
            config.ambient,
          ),
        );
      } catch (error) {
        setError(String(error));
      }
    },
    [config, ingest, setError, transparent],
  );
  useEffect(() => {
    if (transparent && view?.visibility.presentation)
      void action("ambientDesktop");
  }, [transparent, view?.visibility.presentation, action]);
  useEffect(() => {
    function emergency(event: KeyboardEvent) {
      if (
        event.ctrlKey &&
        event.altKey &&
        event.shiftKey &&
        event.code === "KeyH"
      ) {
        event.preventDefault();
        void action("hideAll");
      }
    }
    window.addEventListener("keydown", emergency);
    return () => window.removeEventListener("keydown", emergency);
  }, [action]);
  return { view, error: error || view?.error, action, refresh };
}

export type VisualController = ReturnType<typeof useVisualController>;
