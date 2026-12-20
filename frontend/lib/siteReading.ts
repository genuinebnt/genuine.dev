import { readMotionPrefs } from "./motion";
import { CODE_CHOICES, type CodeChoice, type ReadingPrefs } from "./siteExtras";

/**
 * What a first-time reader sees before touching Aa, and how much the site moves
 * (Settings → Reading and motion). Mirrors `backend/src/domain/site_reading.rs`.
 * The boot script puts it on `window.__siteReading` so a reader's own stored choice
 * overrides it field by field and anything they never chose follows the owner.
 */
export type TextSize = "small" | "default" | "large";
export type LineSpacingChoice = "compact" | "default" | "relaxed";
export type FootnoteChoice = "side" | "hover" | "end";
export type MotionLevel = "full" | "calm" | "off";

export const TEXT_SIZES: readonly TextSize[] = ["small", "default", "large"];
export const MOTION_LEVELS: readonly MotionLevel[] = ["full", "calm", "off"];

/** The moments the owner can switch off one by one; each is read by `claimMoment` or its own stylesheet rule. */
export type Moments = { finish: boolean; covers: boolean };

export type SiteReading = {
  text_size: TextSize;
  line_spacing: LineSpacingChoice;
  footnotes: FootnoteChoice;
  code_lines: CodeChoice;
  code_wrap: CodeChoice;
  motion: MotionLevel;
  moments: Moments;
  /** Single-key shortcuts for readers who are not signed in. */
  reader_shortcuts: boolean;
};

export const DEFAULT_SITE_READING: SiteReading = {
  text_size: "default",
  line_spacing: "default",
  footnotes: "side",
  code_lines: "auto",
  code_wrap: "auto",
  motion: "full",
  moments: { finish: true, covers: true },
  reader_shortcuts: true,
};

export { CODE_CHOICES };

/** The reading prefs the owner's defaults stand in for. */
export type ReadingDefaults = Pick<ReadingPrefs, "fontScale" | "lineSpacing" | "notes" | "codeLines" | "codeWrap">;

export function readingDefaults(reading: SiteReading): ReadingDefaults {
  return {
    fontScale: reading.text_size,
    lineSpacing: reading.line_spacing,
    notes: reading.footnotes,
    codeLines: reading.code_lines,
    codeWrap: reading.code_wrap,
  };
}

/**
 * The attributes the site's motion choice puts on `html`. `off` is the reader's reduce-motion chosen for
 * everyone: `motion` follows it, and `applyMotion` keeps it when a reader changes their own switch.
 */
export function motionAttributes(reading: SiteReading): { motion?: "reduce"; siteMotion?: "calm" | "off"; momentsOff?: string } {
  const off = (Object.keys(reading.moments) as (keyof Moments)[]).filter((name) => !reading.moments[name]);
  return {
    ...(reading.motion === "off" ? { motion: "reduce" as const, siteMotion: "off" as const } : {}),
    ...(reading.motion === "calm" ? { siteMotion: "calm" as const } : {}),
    ...(off.length ? { momentsOff: off.join(" ") } : {}),
  };
}

/** Puts the owner's motion choice on the live page, for the settings preview and after a save. */
export function applySiteMotion(reading: SiteReading) {
  const root = document.documentElement;
  const attributes = motionAttributes(reading);
  for (const name of ["siteMotion", "momentsOff"] as const) {
    const value = attributes[name];
    if (value) root.dataset[name] = value;
    else delete root.dataset[name];
  }
  if (attributes.motion) root.dataset.motion = attributes.motion;
  else if (!readMotionPrefs().reduceMotion) delete root.dataset.motion;
}

/** True when the owner switched this moment off. Safe on the server, where nothing is off. */
export function momentSwitchedOff(name: keyof Moments): boolean {
  if (typeof document === "undefined") return false;
  return (document.documentElement.dataset.momentsOff ?? "").split(" ").includes(name);
}

declare global {
  interface Window {
    __siteReading?: ReadingDefaults;
  }
}
