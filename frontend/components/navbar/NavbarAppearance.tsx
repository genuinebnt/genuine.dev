"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import {
  isLightTheme,
  isSessionThemeAutoByTime,
  resolveTimeOfDay,
  resolveVariantForMode,
  setSessionTheme,
  setSessionThemeAutoByTime,
} from "../../lib/theme";
import { AutoIcon, MoonIcon, SunIcon } from "./icons";

/** How often the "auto" mode rechecks the clock while the tab stays open —
 *  frequent enough that crossing the day/night boundary during a long reading
 *  session actually flips the theme, cheap enough to not matter. */
const AUTO_RECHECK_MS = 60_000;

function useAppearanceMode() {
  const [light, setLight] = useState(false);
  const [auto, setAuto] = useState(false);

  useLayoutEffect(() => {
    const sync = () => setLight(isLightTheme());
    sync();
    setAuto(isSessionThemeAutoByTime());
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!auto) return;
    const recheck = () => {
      const wanted = resolveTimeOfDay();
      if ((wanted === "light") !== isLightTheme()) setSessionTheme(resolveVariantForMode(wanted));
    };
    const id = setInterval(recheck, AUTO_RECHECK_MS);
    document.addEventListener("visibilitychange", recheck);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, [auto]);

  function toggle() {
    // Cycle: light → dark → auto (follows time of day) → light.
    if (auto) {
      setAuto(false);
      setLight(true);
      setSessionTheme(resolveVariantForMode("light"));
    } else if (light) {
      setAuto(false);
      setLight(false);
      setSessionTheme(resolveVariantForMode("dark"));
    } else {
      setAuto(true);
      setSessionThemeAutoByTime();
      setLight(resolveTimeOfDay() === "light");
    }
  }

  const mode = auto ? "auto" : light ? "light" : "dark";
  return { light, auto, mode, toggle };
}

export function NavbarAppearanceCompact() {
  const { light, auto, mode, toggle } = useAppearanceMode();

  return (
    <div className="nav-tray-rail-cell nav-tray-appearance">
      <button
        type="button"
        className="nav-tray-mode-btn nav-tray-mode-btn-compact"
        onClick={toggle}
        title={`Switch to ${auto ? "light" : light ? "dark" : "auto (time of day)"} (preview)`}
        aria-label={`Appearance: ${mode}. Switch to ${auto ? "light" : light ? "dark" : "auto"}.`}
        aria-pressed={light}
      >
        <span className="nav-tray-mode-ic" aria-hidden>
          {auto ? <AutoIcon /> : light ? <SunIcon /> : <MoonIcon />}
        </span>
        <span className="nav-tray-mode-lbl">{mode}</span>
      </button>
    </div>
  );
}

/** Preview-only light/dark/auto flip — persist via admin theme settings. */
export default function NavbarAppearance() {
  const { light, auto, mode, toggle } = useAppearanceMode();

  return (
    <div className="nav-tray-widget nav-tray-appearance">
      <button
        type="button"
        className="nav-tray-mode-btn"
        onClick={toggle}
        title={`Switch to ${auto ? "light" : light ? "dark" : "auto (time of day)"} (preview)`}
        aria-label={`Appearance: ${mode}. Switch to ${auto ? "light" : light ? "dark" : "auto"}.`}
        aria-pressed={light}
      >
        <span className="nav-tray-mode-ic" aria-hidden>
          {auto ? <AutoIcon /> : light ? <SunIcon /> : <MoonIcon />}
        </span>
        <span className="nav-tray-mode-lbl">{mode}</span>
      </button>
    </div>
  );
}
