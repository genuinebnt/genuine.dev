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

/** Preview-only light/dark/auto flip — persist via admin theme settings. */
export default function NavbarAppearance() {
  const { light, auto, mode, toggle } = useAppearanceMode();
  const next = auto ? "light" : light ? "dark" : "auto (time of day)";

  return (
    <button
      type="button"
      className="nav-ic-btn"
      onClick={toggle}
      title={`Appearance: ${mode} — switch to ${next} (preview)`}
      aria-label={`Appearance: ${mode}. Switch to ${next}.`}
      aria-pressed={light}
    >
      {auto ? <AutoIcon /> : light ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
