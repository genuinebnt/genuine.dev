"use client";

import { useEffect, useState } from "react";
import { DENSITIES, ZOOM_STEPS, readComfortPrefs, writeComfortPrefs, type ComfortPrefs } from "../../lib/comfort";
import { festivalMoves, readMotionPrefs, writeMotionPrefs, type MotionPrefs } from "../../lib/motion";
import {
  currentTheme,
  familyOfVariant,
  isLightTheme,
  pickableFamilies,
  readerAccent,
  readerMode,
  setReaderAccent,
  setReaderFamily,
  setReaderMode,
  siteAccentWords,
  type ThemeMode,
} from "../../lib/theme";
import { AccentSwatches } from "../appearance/AccentSwatches";
import { FamilyCards } from "../appearance/FamilyCards";

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: "system", label: "System" },
  { mode: "dark", label: "Dark" },
  { mode: "light", label: "Light" },
];

type Look = { mode: ThemeMode; light: boolean; family: string; accent: string; motion: MotionPrefs; comfort: ComfortPrefs; festival: boolean };

function readLook(): Look {
  return {
    mode: readerMode(),
    light: isLightTheme(),
    family: familyOfVariant(currentTheme().theme),
    accent: readerAccent(),
    motion: readMotionPrefs(),
    comfort: readComfortPrefs(),
    festival: document.documentElement.dataset.festival !== undefined,
  };
}

/** The look as it is now, whoever changes it: this panel, the mode button, `T` or the palette. */
function useLook(): Look {
  const [look, setLook] = useState<Look>(readLook);
  useEffect(() => {
    const observer = new MutationObserver(() => setLook(readLook()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent", "data-accent-default", "data-accent-words", "data-motion", "data-festival", "data-festival-motion", "data-zoom", "data-contrast", "data-readable", "data-slow-motion"],
    });
    return () => observer.disconnect();
  }, []);
  return look;
}

function ModeField({ mode: current, label }: { mode: ThemeMode; label: string }) {
  return (
    <div className="thp-fld">
      <span className="k-lab">{label}</span>
      <div className="thp-seg" role="group" aria-label={label}>
        {MODES.map(({ mode, label }) => (
          <button key={mode} type="button" className={current === mode ? "on" : ""} aria-pressed={current === mode} onClick={(event) => setReaderMode(mode, event.currentTarget)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function AccentField({ accent }: { accent: string }) {
  return (
    <div className="thp-fld">
      <span className="k-lab">Accent</span>
      <AccentSwatches label="Accent" accent={accent} onChange={setReaderAccent} />
    </div>
  );
}

/** The two choices people change most, for a phone's "You" sheet; `AppearancePanel` is one row further. */
export function QuickLook() {
  const look = useLook();
  return (
    <div className="thp-body">
      <ModeField mode={look.mode} label="Page" />
      <AccentField accent={look.accent} />
    </div>
  );
}

/**
 * A reader's own look (Themes board): mode, theme family, accent, motion and comfort, all kept in this browser. The owner's
 * defaults live in Settings → Appearance. It is drawn only once someone has opened it, so it can read the browser straight away.
 */
export function AppearancePanel() {
  const look = useLook();
  const accentWords = look.motion.accentWords ?? siteAccentWords();

  return (
    <div className="thp-body">
      <ModeField mode={look.mode} label="Mode" />
      <div className="thp-fld">
        <span className="k-lab">Theme</span>
        <FamilyCards label="Theme" families={pickableFamilies()} light={look.light} value={look.family} onChange={setReaderFamily} />
      </div>
      <AccentField accent={look.accent} />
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
        {look.festival && (
          <button
            type="button"
            className="k-switch"
            role="switch"
            aria-checked={festivalMoves(look.motion)}
            onClick={() => writeMotionPrefs({ festivalAnimation: !festivalMoves(look.motion) }, siteAccentWords())}
          >
            <span className="k-track" />
            Festival animation
          </button>
        )}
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
  );
}
