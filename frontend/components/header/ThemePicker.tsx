"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ACCENT_PRESETS,
  STORAGE,
  THEME_FAMILIES,
  familyOfVariant,
  isAccentPreset,
  isLightTheme,
  resolveThemeForPath,
  resolveVariantForMode,
  setSessionAccent,
  setSessionTheme,
  type ThemeKey,
} from "../../lib/theme";
import { PALETTE_BY_KEY } from "../../lib/themePalettes";

const ACCENT_LABELS: Record<(typeof ACCENT_PRESETS)[number], string> = {
  copper: "Copper",
  teal: "Teal",
  violet: "Violet",
  blue: "Blue",
  rose: "Rose",
  gold: "Gold",
};

type Look = { light: boolean; family: string; accent: string };

function readLook(pathname: string): Look {
  const sessionAccent = sessionStorage.getItem(STORAGE.sessionAccent);
  return {
    light: isLightTheme(),
    family: familyOfVariant(resolveThemeForPath(pathname).theme),
    accent: isAccentPreset(sessionAccent) ? sessionAccent : "theme",
  };
}

/**
 * The header's appearance popover: mode, theme family and accent, as this reader's
 * choice for the session (the owner's site default lives in Settings → Appearance).
 */
export function ThemePicker({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<Look>({ light: false, family: "genuine", accent: "theme" });
  const wrapRef = useRef<HTMLSpanElement>(null);

  const sync = useCallback(() => setLook(readLook(pathname)), [pathname]);

  useEffect(() => {
    sync();
    // Another control (the mode toggle, `T`) can change the theme while this is open.
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-accent"] });
    return () => observer.disconnect();
  }, [sync]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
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
    const variant: ThemeKey = (isLightTheme() ? (family.light ?? family.dark) : (family.dark ?? family.light)) ?? "dark";
    setSessionTheme(variant);
  }

  return (
    <span className="thp-wrap" ref={wrapRef}>
      <button
        className={`hd-ib${open ? " is-open" : ""}`}
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Theme and accent"
        aria-label="Theme and accent"
        aria-expanded={open}
      >
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 0 0 12z" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {open && (
        <div className="thp-pop" role="dialog" aria-label="Theme and accent">
          <div className="thp-head">
            <b>Appearance</b>
            <span className="thp-cap">this visit</span>
          </div>
          <div className="thp-seg" role="group" aria-label="Mode">
            <button type="button" className={look.light ? "" : "on"} onClick={() => setSessionTheme(resolveVariantForMode("dark"))}>
              Dark
            </button>
            <button type="button" className={look.light ? "on" : ""} onClick={() => setSessionTheme(resolveVariantForMode("light"))}>
              Light
            </button>
          </div>
          <div className="thp-fam" role="group" aria-label="Theme">
            {THEME_FAMILIES.map((family) => {
              const palette = PALETTE_BY_KEY[family.dark ?? family.light ?? "dark"];
              return (
                <button
                  key={family.key}
                  type="button"
                  className={look.family === family.key ? "on" : ""}
                  aria-pressed={look.family === family.key}
                  onClick={() => pickFamily(family.key)}
                >
                  <i style={{ "--tb": palette?.bg, "--ta": palette?.acc } as CSSProperties} />
                  {family.name}
                </button>
              );
            })}
          </div>
          <div className="thp-acs" role="group" aria-label="Accent">
            <button
              type="button"
              className={look.accent === "theme" ? "on" : ""}
              style={{ "--sw": "conic-gradient(var(--acc), var(--vio), var(--grn), var(--acc))" } as CSSProperties}
              aria-label="Theme default"
              aria-pressed={look.accent === "theme"}
              onClick={() => setSessionAccent("")}
            />
            {ACCENT_PRESETS.map((name) => (
              <button
                key={name}
                type="button"
                data-accent-swatch={name}
                className={look.accent === name ? "on" : ""}
                aria-label={ACCENT_LABELS[name]}
                aria-pressed={look.accent === name}
                onClick={() => setSessionAccent(name)}
              />
            ))}
          </div>
        </div>
      )}
    </span>
  );
}
