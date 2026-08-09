"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  THEME_FAMILIES,
  applyThemeForPath,
  clearSessionTheme,
  familyOfVariant,
  hasSessionTheme,
  isLightTheme,
  resolveThemeForPath,
  SITE_THEME_FALLBACK,
  setSessionAccent,
  setSessionTheme,
  type ThemeKey,
} from "../../lib/theme";
import { PALETTE_BY_KEY } from "../../lib/themePalettes";

const ACCENT_PRESETS = ["#00d4a4", "#f0703c", "#60a5fa", "#a78bfa", "#ef5350", "#f59e0b"] as const;

/** Effective theme/accent = session override (navbar) → per-page override → site default,
 *  resolved through the same precedence the boot script and SSR use — reimplementing this
 *  ad hoc (as an earlier version did, via `resolveAuto(site.theme)`) drops the site's `mode`
 *  and any page override, so it disagrees with what's actually applied to the document. */
function readEffectiveTheme(pathname: string): { theme: string; accent: string } {
  const site = window.__siteTheme ?? SITE_THEME_FALLBACK;
  const resolved = resolveThemeForPath(pathname);
  return { theme: resolved.theme, accent: resolved.accent ?? site.accent };
}

/**
 * Theme family + accent picker — applies a session-only override (resets next session).
 *
 * The swatch rows live in a flyout that opens to the *left* of the trigger: this widget
 * sits in the right-hand cluster, so a panel anchored the usual way would open past the
 * viewport edge.
 */
export default function NavbarThemePicker({
  pathname,
  onRestore,
}: {
  pathname: string;
  onRestore?: () => void;
}) {
  const [activeTheme, setActiveTheme] = useState<string>("dark");
  const [activeAccent, setActiveAccent] = useState("#00d4a4");
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const sync = useCallback(() => {
    const saved = readEffectiveTheme(pathname);
    setActiveTheme(saved.theme);
    setActiveAccent(saved.accent);
    setIsPreviewing(hasSessionTheme());
  }, [pathname]);

  const syncFromSaved = useCallback(() => {
    clearSessionTheme();
    sync();
    onRestore?.();
  }, [onRestore, sync]);

  // Re-syncs the display on route change (a per-page override can change the effective
  // theme/accent) *and* whenever another widget — e.g. the appearance toggle — changes
  // the applied theme, so this picker's swatch highlighting never disagrees with reality.
  useEffect(() => {
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "style"],
    });
    return () => observer.disconnect();
  }, [sync]);

  useEffect(() => {
    applyThemeForPath(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointer = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  function pickFamily(familyKey: string) {
    const family = THEME_FAMILIES.find((f) => f.key === familyKey);
    if (!family) return;
    // Read the live applied mode rather than `activeTheme` state — a sibling widget (the
    // appearance toggle) can change the mode without this component's state hearing about
    // it before the click, so trusting local state here previously reverted mode on switch.
    const variant: ThemeKey =
      (isLightTheme() ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? "dark";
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
  const customAccent = !ACCENT_PRESETS.some((p) => p.toLowerCase() === activeAccent.toLowerCase());

  return (
    <div className="nav-theme" ref={wrapRef}>
      <button
        type="button"
        className="nav-ic-btn nav-theme-trigger"
        aria-expanded={open}
        aria-label="Theme and accent"
        title="Theme and accent (preview)"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="nav-theme-dot" style={{ background: activeAccent }} aria-hidden />
      </button>

      <div className={`nav-theme-panel${open ? " is-open" : ""}`} aria-hidden={!open}>
        <div className="nav-sw-row" role="group" aria-label="Theme">
          {THEME_FAMILIES.map((f) => {
            // A flat dot in the family's own signature accent — the two-tone split reads as
            // noise at this size once there are more than a few families; one recognisable
            // color per theme is what actually lets you tell them apart at a glance.
            const p = PALETTE_BY_KEY[f.dark ?? f.light ?? "dark"];
            return (
              <button
                key={f.key}
                type="button"
                className={`nav-sw${activeFamily === f.key ? " active" : ""}`}
                style={{ background: p?.acc, color: p?.acc }}
                title={f.name}
                aria-label={`${f.name} theme`}
                aria-pressed={activeFamily === f.key}
                onClick={() => pickFamily(f.key)}
              />
            );
          })}
        </div>

        <span className="nav-sw-pipe" aria-hidden>
          |
        </span>

        <div className="nav-sw-row" role="group" aria-label="Accent color">
          {ACCENT_PRESETS.map((hex) => (
            <button
              key={hex}
              type="button"
              className={`nav-sw${activeAccent.toLowerCase() === hex ? " active" : ""}`}
              style={{ background: hex, color: hex }}
              title={hex}
              aria-label={`Accent ${hex}`}
              aria-pressed={activeAccent.toLowerCase() === hex}
              onClick={() => pickAccent(hex)}
            />
          ))}
          <label className={`nav-sw-custom${customAccent ? " active" : ""}`} title="Custom accent">
            <span className="nav-sw-custom-dot" style={{ background: activeAccent }} aria-hidden />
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
          className="nav-sw-reset"
          title="Restore saved theme"
          onClick={syncFromSaved}
          disabled={!isPreviewing}
          aria-label="Restore saved theme"
        >
          ⟲
        </button>
      </div>
    </div>
  );
}
