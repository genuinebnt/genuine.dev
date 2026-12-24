"use client";

import { useSyncExternalStore } from "react";
import { isLightTheme, nextReaderMode, readerMode, type ThemeMode } from "./theme";

function onModeChange(tell: () => void): () => void {
  const observer = new MutationObserver(tell);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-theme-mode"] });
  return () => observer.disconnect();
}

/**
 * Whether the page is light, whichever theme family it wears; follows every switch. For words and logic only: the page the server
 * sends always says "no", so a drawing chosen by this would show dark first. Those use the classes `when-light` and `when-dark`.
 */
export const useLightMode = (): boolean => useSyncExternalStore(onModeChange, isLightTheme, () => false);

/** The mode the reader is in, `system` included; also for words only, as the server's page always says "system". */
export const useReaderMode = (): ThemeMode => useSyncExternalStore(onModeChange, readerMode, () => "system" as const);

/** The mode the header's button goes to next. */
export const useNextMode = (): ThemeMode => useSyncExternalStore(onModeChange, nextReaderMode, () => "light" as const);
