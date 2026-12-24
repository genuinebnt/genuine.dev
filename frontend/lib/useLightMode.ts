"use client";

import { useSyncExternalStore } from "react";
import { isLightTheme } from "./theme";

function onModeChange(tell: () => void): () => void {
  const observer = new MutationObserver(tell);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/**
 * Whether the page is light, whichever theme family it wears; follows every switch. For words and logic only: the page the server
 * sends always says "no", so a drawing chosen by this would show dark first. Those use the classes `when-light` and `when-dark`.
 */
export const useLightMode = (): boolean => useSyncExternalStore(onModeChange, isLightTheme, () => false);
