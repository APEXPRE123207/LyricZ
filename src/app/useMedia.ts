import { useEffect, useState } from "react";
import { isDesktop } from "../platform/desktop";
import { playbackAnchor } from "./playbackClock";
import {
  getMedia,
  listenMedia,
  setPlayerPreferences,
  type MediaSnapshot,
  type PlayerPreferences,
} from "../platform/media";

export type LiveMedia = { snapshot: MediaSnapshot; receivedAt: number };

export function useMedia(preferences?: PlayerPreferences) {
  const [media, setMedia] = useState<LiveMedia>();
  const [connectionError, setConnectionError] = useState("");
  const [preferencesError, setPreferencesError] = useState("");
  useEffect(() => {
    if (!isDesktop()) return;
    let closed = false;
    function update(snapshot: MediaSnapshot) {
      if (closed) return;
      const receivedAt = playbackAnchor(
        performance.now(),
        Date.now(),
        snapshot.sampledAtMs,
      );
      setMedia((previous) =>
        previous && previous.snapshot.revision >= snapshot.revision
          ? previous
          : { snapshot, receivedAt },
      );
    }
    const subscription = listenMedia(update);
    void subscription
      .then(() => getMedia())
      .then(update, (error: unknown) => {
        if (!closed) setConnectionError(String(error));
      });
    return () => {
      closed = true;
      void subscription.then((unlisten) => unlisten()).catch(() => undefined);
    };
  }, []);
  useEffect(() => {
    if (!isDesktop()) return;
    if (!preferences) return;
    let superseded = false;
    void setPlayerPreferences(preferences).then(
      () => {
        if (!superseded) setPreferencesError("");
      },
      (error: unknown) => {
        if (!superseded) setPreferencesError(String(error));
      },
    );
    return () => {
      superseded = true;
    };
  }, [preferences]);
  return { media, error: connectionError || preferencesError };
}
