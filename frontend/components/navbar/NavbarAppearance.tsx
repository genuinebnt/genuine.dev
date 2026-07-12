"use client";

import { useLayoutEffect, useState } from "react";
import { setSessionTheme, type ThemeKey } from "../../lib/theme";
import { MoonIcon, SunIcon } from "./icons";

// Every theme variant (built-in and custom) sets `color-scheme` in globals.scss /
// customTheme.ts, so it's a reliable light/dark signal — unlike comparing
// `data-theme` against the literal string "light", which only matches the
// default family and misreads every other light variant (ayu-light, etc.) as dark.
function isLightTheme(): boolean {
  return getComputedStyle(document.documentElement).colorScheme === "light";
}

function useAppearanceMode() {
  const [light, setLight] = useState(false);

  useLayoutEffect(() => {
    const sync = () => setLight(isLightTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  function toggle() {
    const next: ThemeKey = light ? "dark" : "light";
    setLight(!light);
    setSessionTheme(next);
  }

  return { light, mode: light ? "light" : "dark", toggle };
}

export function NavbarAppearanceCompact() {
  const { light, mode, toggle } = useAppearanceMode();

  return (
    <div className="nav-tray-rail-cell nav-tray-appearance">
      <button
        type="button"
        className="nav-tray-mode-btn nav-tray-mode-btn-compact"
        onClick={toggle}
        title={`Switch to ${light ? "dark" : "light"} (preview)`}
        aria-label={`Appearance: ${mode}. Switch to ${light ? "dark" : "light"}.`}
        aria-pressed={light}
      >
        <span className="nav-tray-mode-ic" aria-hidden>
          {light ? <SunIcon /> : <MoonIcon />}
        </span>
        <span className="nav-tray-mode-lbl">{mode}</span>
      </button>
    </div>
  );
}

/** Preview-only light/dark flip — persist via admin theme settings. */
export default function NavbarAppearance() {
  const { light, mode, toggle } = useAppearanceMode();

  return (
    <div className="nav-tray-widget nav-tray-appearance">
      <button
        type="button"
        className="nav-tray-mode-btn"
        onClick={toggle}
        title={`Switch to ${light ? "dark" : "light"} (preview)`}
        aria-label={`Appearance: ${mode}. Switch to ${light ? "dark" : "light"}.`}
        aria-pressed={light}
      >
        <span className="nav-tray-mode-ic" aria-hidden>
          {light ? <SunIcon /> : <MoonIcon />}
        </span>
        <span className="nav-tray-mode-lbl">{mode}</span>
      </button>
    </div>
  );
}
