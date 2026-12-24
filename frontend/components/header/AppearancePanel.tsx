"use client";

import { useEffect, useState } from "react";
import { DENSITIES, ZOOM_STEPS, readComfortPrefs, writeComfortPrefs, type ComfortPrefs } from "../../lib/comfort";
import { formatDay, DAY_MS } from "../../lib/dates";
import { isWorld, outfitName, outfitOn, sceneryBack, sceneryOf, today, turnAt, SCENERY_NAME, type FestivalSettings, type SceneryPick } from "../../lib/festivals";
import { festivalMoves, readMotionPrefs, writeMotionPrefs, type MotionPrefs } from "../../lib/motion";
import { readReadingPrefs, type ReadingPrefs } from "../../lib/siteExtras";
import { clockNow, offeredScenery, onSceneryPick, readSceneryPick, siteFestivals, writeSceneryPick } from "../../lib/scenery";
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
import { FontChoice } from "../appearance/FontChoice";
import { SceneryCards, SceneryPicture, paceWords } from "../appearance/SceneryCards";

const MODES: { mode: ThemeMode; label: string }[] = [
  { mode: "system", label: "System" },
  { mode: "dark", label: "Dark" },
  { mode: "light", label: "Light" },
];

type Look = { mode: ThemeMode; light: boolean; family: string; accent: string; motion: MotionPrefs; comfort: ComfortPrefs; font: ReadingPrefs["fontFamily"]; festival: boolean; scenery: SceneryPick };

function readLook(): Look {
  return {
    mode: readerMode(),
    light: isLightTheme(),
    family: familyOfVariant(currentTheme().theme),
    accent: readerAccent(),
    motion: readMotionPrefs(),
    comfort: readComfortPrefs(),
    font: readReadingPrefs().fontFamily,
    festival: document.documentElement.dataset.festival !== undefined,
    scenery: readSceneryPick(),
  };
}

/** The look as it is now, whoever changes it: this panel, the mode button, `T` or the palette. */
function useLook(): Look {
  const [look, setLook] = useState<Look>(readLook);
  useEffect(() => {
    const update = () => setLook(readLook());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-accent", "data-accent-default", "data-accent-words", "data-motion", "data-festival", "data-festival-motion", "data-zoom", "data-contrast", "data-font-family", "data-slow-motion"],
    });
    const stop = onSceneryPick(update);
    return () => {
      observer.disconnect();
      stop();
    };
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

function FontField({ font }: { font: ReadingPrefs["fontFamily"] }) {
  return (
    <div className="thp-fld" role="group" aria-label="Font">
      <span className="k-lab">Font</span>
      <FontChoice font={font} />
    </div>
  );
}

/** What a reader can choose from, and what they have now: their own pick, or the site's. */
function sceneryChoice(site: FestivalSettings, pick: SceneryPick) {
  const offered = offeredScenery(site);
  const scenery = sceneryOf(site, pick);
  return { offered, scenery, shown: offered.includes(scenery) ? scenery : ("plain" as const), turn: turnAt(site, today(), pick, clockNow()) };
}

/** Whether the holidays show over the scenery. While one does, it says when a pick will be seen, since the page cannot show it. */
function HolidaysOver({ site, pick }: { site: FestivalSettings; pick: SceneryPick }) {
  const scenery = sceneryOf(site, pick);
  const now = outfitOn(site, today(), pick);
  const holiday = (isWorld(scenery) || scenery === "turns") && now && !isWorld(now) ? now : null;
  const back = holiday && sceneryBack(site, today(), pick);
  if (!site.on) return null;
  return (
    <>
      {holiday && (
        <p className="thp-note">
          <b>{outfitName(holiday)} is on.</b> {back && `${scenery === "turns" ? "The worlds show" : `${SCENERY_NAME[scenery]} shows`} from ${formatDay(back * DAY_MS, { month: "long" })}.`}
        </p>
      )}
      <button type="button" className="k-switch" role="switch" aria-checked={pick.holidays} onClick={() => writeSceneryPick({ holidays: !pick.holidays })}>
        <span className="k-track" />
        Dress up for holidays
      </button>
    </>
  );
}

/** What the page wears between the holidays. Its picture opens the others (`SceneryGallery`). */
function SceneryField({ site, pick, light, onMore }: { site: FestivalSettings; pick: SceneryPick; light: boolean; onMore: () => void }) {
  const { offered, shown, turn } = sceneryChoice(site, pick);
  const world = shown === "turns" && turn.world ? turn.world.now : shown;
  return (
    <div className="thp-fld">
      <span className="k-lab">Scenery</span>
      <button type="button" className="thp-now" onClick={onMore}>
        <SceneryPicture scenery={world} light={light} />
        <b>
          {SCENERY_NAME[world]}
          <small>
            {shown === "turns" ? paceWords(turn.pace) : `${offered.length - 1} more`}
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 3.5 10.5 8 6 12.5" />
            </svg>
          </small>
        </b>
      </button>
      <HolidaysOver site={site} pick={pick} />
    </div>
  );
}

/** The three choices people change most, for a phone's "You" sheet; `AppearancePanel` is one row further. */
export function QuickLook() {
  const look = useLook();
  return (
    <div className="thp-body">
      <ModeField mode={look.mode} label="Page" />
      <FontField font={look.font} />
      <AccentField accent={look.accent} />
    </div>
  );
}

/** Every scenery to choose from. It takes the panel's place, so the page beside or above it shows each pick at once. */
export function SceneryGallery() {
  const { light, scenery: pick } = useLook();
  const site = siteFestivals();
  if (!site) return null;
  const { offered, shown, turn } = sceneryChoice(site, pick);
  return (
    <div className="thp-body">
      <div className="thp-fld thp-over">
        <HolidaysOver site={site} pick={pick} />
      </div>
      <SceneryCards
        label="Scenery"
        offered={offered}
        light={light}
        value={shown}
        turn={turn}
        onChange={(scenery) => writeSceneryPick({ scenery })}
        onPace={(turns) => writeSceneryPick({ scenery: "turns", turns })}
      />
    </div>
  );
}

/**
 * A reader's own look (Themes board): mode, theme family, font, scenery where the owner lets readers choose it, accent, motion and comfort,
 * all kept in this browser. The owner's
 * defaults live in Settings → Appearance. It is drawn only once someone has opened it, so it can read the browser straight away.
 * Whatever shows it also shows `SceneryGallery` in its place, with the way back, once `onScenery` is called.
 */
export function AppearancePanel({ onScenery }: { onScenery: () => void }) {
  const look = useLook();
  const accentWords = look.motion.accentWords ?? siteAccentWords();
  const site = siteFestivals();

  return (
    <div className="thp-body">
      <ModeField mode={look.mode} label="Mode" />
      <div className="thp-fld">
        <span className="k-lab">Theme</span>
        <FamilyCards label="Theme" families={pickableFamilies()} light={look.light} value={look.family} onChange={setReaderFamily} />
      </div>
      <FontField font={look.font} />
      {site && <SceneryField site={site} pick={look.scenery} light={look.light} onMore={onScenery} />}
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
            Scenery animation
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
