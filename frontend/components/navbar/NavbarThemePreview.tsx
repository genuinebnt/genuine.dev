"use client";

import { useCallback, useEffect, useState } from "react";
import {
  STORAGE,
  THEME_FAMILIES,
  applyThemeForPath,
  clearSessionTheme,
  familyOfVariant,
  hasSessionTheme,
  isThemeKey,
  resolveAuto,
  SITE_THEME_FALLBACK,
  setSessionAccent,
  setSessionTheme,
  type ThemeKey,
} from "../../lib/theme";
import { PALETTE_BY_KEY } from "../../lib/themePalettes";

const ACCENT_PRESETS = ["#00d4a4", "#f0703c", "#60a5fa", "#a78bfa", "#ef5350", "#f59e0b"] as const;

/** Effective theme/accent = session override (navbar) → site default (database). */
function readEffectiveTheme(): { theme: string; accent: string } {
  const site = window.__siteTheme ?? SITE_THEME_FALLBACK;
  const stored = sessionStorage.getItem(STORAGE.sessionTheme);
  const theme: string = stored && isThemeKey(stored) ? stored : resolveAuto(site.theme);
  const accent = sessionStorage.getItem(STORAGE.sessionAccent) ?? site.accent;
  return { theme, accent };
}

/** Is this variant the *light* half of its family? Used to keep the current light/dark
 *  preference stable when switching family (hue) from this widget. */
function isLightVariant(variant: string): boolean {
  return THEME_FAMILIES.some((f) => f.light === variant);
}

/** Navbar theme + accent picker — applies a session-only override (resets next session). */
export default function NavbarThemePreview({
  pathname,
  onRestore,
}: {
  pathname: string;
  onRestore?: () => void;
}) {
  const [activeTheme, setActiveTheme] = useState<string>("dark");
  const [activeAccent, setActiveAccent] = useState("#00d4a4");
  const [isPreviewing, setIsPreviewing] = useState(false);

  const syncFromSaved = useCallback(() => {
    clearSessionTheme();
    const saved = readEffectiveTheme();
    setActiveTheme(saved.theme);
    setActiveAccent(saved.accent);
    setIsPreviewing(false);
    onRestore?.();
  }, [onRestore]);

  useEffect(() => {
    const saved = readEffectiveTheme();
    setActiveTheme(saved.theme);
    setActiveAccent(saved.accent);
    setIsPreviewing(hasSessionTheme());
  }, []);

  useEffect(() => {
    applyThemeForPath(pathname);
  }, [pathname]);

  function pickFamily(familyKey: string) {
    const family = THEME_FAMILIES.find((f) => f.key === familyKey);
    if (!family) return;
    const variant: ThemeKey =
      (isLightVariant(activeTheme) ? (family.light ?? family.dark) : (family.dark ?? family.light)) ??
      "dark";
    setActiveTheme(variant);
    setIsPreviewing(true);
    setSessionTheme(variant);
  }

  function pickAccent(hex: string) {
    setActiveAccent(hex);
    setIsPreviewing(true);
    setSessionAccent(hex);
  }

  const activeFamily = familyOfVariant(activeTheme);

  return (
    <div className="nav-tray-widget nav-tray-theme">
      <div className="nav-tray-themes" role="group" aria-label="Theme preset">
        {THEME_FAMILIES.map((f) => {
          // A flat dot in the family's own signature accent — the two-tone split reads as
          // noise at this size once there are more than a few families; one recognisable
          // color per theme is what actually lets you tell them apart at a glance.
          const p = PALETTE_BY_KEY[f.dark ?? f.light ?? "dark"];
          return (
            <button
              key={f.key}
              type="button"
              className={`tp-sw${activeFamily === f.key ? " active" : ""}`}
              style={{ background: p?.acc }}
              title={f.name}
              aria-label={`${f.name} theme`}
              aria-pressed={activeFamily === f.key}
              onClick={() => pickFamily(f.key)}
            />
          );
        })}
      </div>
      <span className="nav-tray-pipe" aria-hidden>
        |
      </span>
      <div className="nav-tray-accents" role="group" aria-label="Accent color">
        {ACCENT_PRESETS.map((hex) => (
          <button
            key={hex}
            type="button"
            className={`nav-acc-sw${activeAccent.toLowerCase() === hex ? " active" : ""}`}
            style={{ background: hex }}
            title={hex}
            aria-label={`Accent ${hex}`}
            aria-pressed={activeAccent.toLowerCase() === hex}
            onClick={() => pickAccent(hex)}
          />
        ))}
        <label
          className={`accent-pick nav-accent-custom${
            !ACCENT_PRESETS.some((p) => p.toLowerCase() === activeAccent.toLowerCase()) ? " active" : ""
          }`}
          title="Custom accent"
        >
          <span className="accent-dot" style={{ background: activeAccent }} />
          <input
            type="color"
            value={activeAccent}
            onChange={(e) => pickAccent(e.target.value)}
            aria-label="Custom accent color"
          />
        </label>
      </div>
      <button
        type="button"
        className="ft-btn nav-tray-ic-btn nav-tray-reset"
        title="Restore saved theme"
        onClick={syncFromSaved}
        disabled={!isPreviewing}
        aria-label="Restore saved theme"
      >
        ⟲
      </button>
    </div>
  );
}
