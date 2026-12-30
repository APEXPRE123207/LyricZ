import { useEffect, useState } from "react";
import {
  decodeSettings,
  defaultSettings,
  encodeSettings,
  settingsKey,
  type Settings,
} from "./settings";

function loadSettings() {
  try {
    return decodeSettings(localStorage.getItem(settingsKey));
  } catch {
    return {
      settings: defaultSettings(),
      notice: "Local storage could not be read",
      writable: false,
    };
  }
}

export function useSettings() {
  const [initial] = useState(loadSettings);
  const [settings, setSettings] = useState(initial.settings);
  const [writable, setWritable] = useState(initial.writable);
  const [status, setStatus] = useState(
    writable ? "Saving locally" : "Session only",
  );

  useEffect(() => {
    if (!writable) return;
    try {
      localStorage.setItem(settingsKey, encodeSettings(settings));
      setStatus("Saved on this device");
    } catch {
      setStatus("Local storage write failed");
    }
  }, [settings, writable]);

  function restore() {
    setWritable(true);
    setSettings(defaultSettings());
  }

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  return {
    settings,
    setSettings,
    update,
    restore,
    status,
    notice: initial.notice,
  };
}
