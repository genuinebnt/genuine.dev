"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { DEFAULT_COMFORT, DENSITIES, ZOOM_STEPS, readComfortPrefs, writeComfortPrefs, type ComfortPrefs } from "../../lib/comfort";
import { customAccent } from "../../lib/accentCustom";
import { ColorField } from "../ui/ColorField";
import IconButton from "../ui/IconButton";
import { readMotionPrefs, writeMotionPrefs, type MotionPrefs } from "../../lib/motion";
import {
  ACCENT_PRESETS,
  STORAGE,
  currentTheme,
  familyOfVariant,
  isAccentPreset,
  isCustomAccent,
  isLightTheme,
  pickableFamilies,
  sessionMode,
  setSessionAccent,
  setSessionFamily,
  setSessionMode,
  siteAccentWords,
  type ThemeMode,
} from "../../lib/theme";
import { PALETTE_BY_KEY } from "../../lib/themePalettes";
import { KeyHint } from "../KeyHint";

const ACCENT_LABELS: Record<(typeof ACCENT_PRESETS)[number], string> = {
  red: "Red",
  teal: "Teal",
  orange: "Orange",
  blue: "Blue",
  purple: "Purple",
  yellow: "Yellow",
  copper: "Copper",
  rose: "Rose",
  sky: "Sky",
};

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: "system", label: "System" },
  { mode: "dark", label: "Dark" },
  { mode: "light", label: "Light" },
];

type Look = { mode: ThemeMode; light: boolean; family: string; accent: string; customHex: string | null; motion: MotionPrefs; comfort: ComfortPrefs };

function readLook(): Look {
  const sessionAccent = sessionStorage.getItem(STORAGE.sessionAccent);
  return {
    mode: sessionMode(),
    light: isLightTheme(),
    family: familyOfVariant(currentTheme().theme),
    accent: isAccentPreset(sessionAccent) ? sessionAccent : isCustomAccent(sessionAccent) ? "custom" : "theme",
    customHex: isCustomAccent(sessionAccent) ? sessionAccent : null,
    motion: readMotionPrefs(),
    comfort: readComfortPrefs(),
  };
}

const INITIAL: Look = {
  mode: "system",
  light: false,
  family: "genuine",
  accent: "theme",
  customHex: null,
  motion: { accentWords: null, reduceMotion: false },
  comfort: DEFAULT_COMFORT,
};

const STARTER_CUSTOM_ACCENT = "#4f8cff";

/** The custom colour's field, with what contrast it ended up at so an adjusted pick is never a surprise. */
function CustomAccentRow({ hex }: { hex: string }) {
  const { dark, light } = customAccent(hex);
  const adjusted = dark.adjusted || light.adjusted;
  return (
    <div className="thp-custom">
      <ColorField value={hex} onChange={setSessionAccent} ariaLabel="Custom accent colour" />
      <small className="mono">
        Dark {dark.ratio.toFixed(1)}:1 · Light {light.ratio.toFixed(1)}:1{adjusted ? " · adjusted to read" : ""}
      </small>
    </div>
  );
}

/** ⌘⇧L (Ctrl+Shift+L elsewhere), as the board's popover shows. */
function isAppearanceShortcut(e: KeyboardEvent) {
  return (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "l";
}

/**
 * The header's Appearance popover (Themes board): mode, theme family, accent and
 * motion, as this reader's own choice. Mode, family and accent last the session;
 * motion is kept in this browser. The owner's defaults live in Settings → Appearance.
 */
export function ThemePicker() {
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<Look>(INITIAL);
  const wrapRef = useRef<HTMLSpanElement>(null);

  const sync = useCallback(() => setLook(readLook()), []);

  useEffect(() => {
    sync();
    // Another control (the mode button, `T`, the palette) can change these while it's open.
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent", "data-accent-words", "data-motion", "data-zoom", "data-contrast", "data-readable", "data-slow-motion"],
    });
    return () => observer.disconnect();
  }, [sync]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if (!isAppearanceShortcut(e)) return;
      e.preventDefault();
      setOpen((v) => !v);
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Element;
      // The colour field's popover is portalled out of the picker, so a click in it is still a click inside.
      if (!wrapRef.current?.contains(target) && !target.closest(".k-colour")) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  const accentWords = look.motion.accentWords ?? siteAccentWords();

  return (
    <span className="thp-wrap" ref={wrapRef}>
      <IconButton label="Appearance" hint="appearance" open={open} onClick={() => setOpen((v) => !v)}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 2a6 6 0 0 0 0 12z" fill="currentColor" stroke="none" />
        </svg>
      </IconButton>
      {open && (
        <div ref={leaveMotion} className="thp-pop" role="dialog" aria-label="Appearance">
          <div className="thp-head">
            <b>Appearance</b>
            <KeyHint>⌘⇧L</KeyHint>
          </div>
          <div className="thp-fld">
            <span className="k-lab">Mode</span>
            <div className="thp-seg" role="group" aria-label="Mode">
              {MODES.map(({ mode, label }) => (
                <button
                  key={mode}
                  type="button"
                  className={look.mode === mode ? "on" : ""}
                  aria-pressed={look.mode === mode}
                  onClick={() => setSessionMode(mode)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="thp-fld">
            <span className="k-lab">Theme</span>
            <div className="thp-g" role="group" aria-label="Theme">
              {pickableFamilies().map((family) => {
                const variant = look.light ? (family.light ?? family.dark) : (family.dark ?? family.light);
                const palette = PALETTE_BY_KEY[variant ?? "dark"];
                return (
                  <button
                    key={family.key}
                    type="button"
                    className={`thc${look.family === family.key ? " on" : ""}`}
                    aria-pressed={look.family === family.key}
                    onClick={() => setSessionFamily(family.key)}
                  >
                    <span
                      className="sw2"
                      style={{ "--tb": palette?.bg, "--tf": palette?.text, "--ta": palette?.acc } as CSSProperties}
                    >
                      <i />
                    </span>
                    <b>
                      <span>{family.name}</span>
                      <small>{family.mood}</small>
                    </b>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="thp-fld">
            <span className="k-lab">Accent</span>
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
              <button
                type="button"
                data-accent-swatch="custom"
                className={look.accent === "custom" ? "on" : ""}
                style={look.customHex ? ({ "--sw": look.customHex } as CSSProperties) : undefined}
                aria-label="Custom colour"
                aria-pressed={look.accent === "custom"}
                onClick={() => setSessionAccent(look.customHex ?? STARTER_CUSTOM_ACCENT)}
              />
            </div>
            {look.customHex && <CustomAccentRow hex={look.customHex} />}
          </div>
          <div className="thp-fld">
            <span className="k-lab">Motion</span>
            <button
              type="button"
              className="k-switch"
              role="switch"
              aria-checked={accentWords}
              onClick={() => writeMotionPrefs({ accentWords: !accentWords }, siteAccentWords())}
            >
              <span className="k-track" />
              Animated accent words
            </button>
            <button
              type="button"
              className="k-switch"
              role="switch"
              aria-checked={look.motion.reduceMotion}
              onClick={() => writeMotionPrefs({ reduceMotion: !look.motion.reduceMotion }, siteAccentWords())}
            >
              <span className="k-track" />
              Reduce motion
            </button>
          </div>
          <div className="thp-fld">
            <span className="k-lab">Comfort</span>
            <div className="thp-seg" role="group" aria-label="Page size">
              {ZOOM_STEPS.map((step) => (
                <button
                  key={step}
                  type="button"
                  className={look.comfort.zoom === step ? "on" : ""}
                  aria-pressed={look.comfort.zoom === step}
                  onClick={() => writeComfortPrefs({ zoom: step })}
                >
                  {step}%
                </button>
              ))}
            </div>
            <div className="thp-seg" role="group" aria-label="List rows">
              {DENSITIES.map((density) => (
                <button
                  key={density}
                  type="button"
                  className={look.comfort.density === density ? "on" : ""}
                  aria-pressed={look.comfort.density === density}
                  onClick={() => writeComfortPrefs({ density })}
                >
                  {density === "compact" ? "Compact" : "Comfortable"}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="k-switch"
              role="switch"
              aria-checked={look.comfort.highContrast}
              onClick={() => writeComfortPrefs({ highContrast: !look.comfort.highContrast })}
            >
              <span className="k-track" />
              High contrast
            </button>
            <button
              type="button"
              className="k-switch"
              role="switch"
              aria-checked={look.comfort.readableFont}
              onClick={() => writeComfortPrefs({ readableFont: !look.comfort.readableFont })}
            >
              <span className="k-track" />
              Readable font
            </button>
            <button
              type="button"
              className="k-switch"
              role="switch"
              aria-checked={look.comfort.slowMotion}
              onClick={() => writeComfortPrefs({ slowMotion: !look.comfort.slowMotion })}
            >
              <span className="k-track" />
              Slow motion ×5
            </button>
          </div>
        </div>
      )}
    </span>
  );
}
