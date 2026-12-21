import { useSyncExternalStore } from "react";
import { COMFORT_CHANGED, COMFORT_PREFS_KEY, parseComfortPrefs, type ComfortPrefs } from "./comfort";

function subscribe(listener: () => void) {
  window.addEventListener(COMFORT_CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(COMFORT_CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}

function readRaw(): string | null {
  try {
    return localStorage.getItem(COMFORT_PREFS_KEY);
  } catch {
    return null;
  }
}

/** The reader's comfort settings, kept current when another control (the Aa popover, Settings) changes them. */
export function useComfortPrefs(): ComfortPrefs {
  return parseComfortPrefs(useSyncExternalStore(subscribe, readRaw, () => null));
}
