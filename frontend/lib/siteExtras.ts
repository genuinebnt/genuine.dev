/** Client-only site extras: reading prefs, status line, clock TZ. */

import { holdPlace, readersPlace } from "./scrollMemory";
import type { CoverFocus } from "./cover/focus";
import type { CoverSpec } from "./cover/spec";
import { storedRecord } from "./storedRecord";

export const READING_PREFS_KEY = "readingPrefs";
export const EDITOR_AUTOSAVE_PREFIX = "editor-autosave:";
export const GRAMMAR_CHECK_ENABLED_KEY = "grammarCheckEnabled";

export type ReadingPrefs = {
  proseWidth: "narrow" | "standard" | "wide";
  fontScale: (typeof FONT_SCALES)[number];
  fontFamily: (typeof FONT_FAMILIES)[number];
  lineSpacing: "compact" | "default" | "relaxed";
  /** Extra space between letters and between words in prose (M345); code keeps its own. */
  letterSpacing: (typeof SPACING_STEPS)[number];
  wordSpacing: (typeof SPACING_STEPS)[number];
  /** The gap between paragraphs (M182). */
  paragraphSpacing: (typeof PARAGRAPH_SPACINGS)[number];
  /** Where footnotes show: in the margin beside their reference, on hover, or listed at the end. */
  notes: "side" | "hover" | "end";
  /** Prose ligatures (`->` as an arrow and the like); code keeps its own font's. */
  ligatures: boolean;
  /** Zen: the reading page with everything but the words faded out. */
  focusMode: boolean;
  /** Zen's page colour. `site` keeps the theme the reader already has. */
  zenPage: "site" | "night" | "paper" | "day";
  /** The page colour while reading outside Zen. `sepia` is warm paper; it follows the reader on reading pages only. */
  pageTone: (typeof PAGE_TONES)[number];
  /** Zen dims every paragraph but the one being read. */
  focusParagraph: boolean;
  /** Zen leaves images and figures out. */
  hideImages: boolean;
  /** Ambient reading: the page chrome dims, and fades further while scrolling down. Zen hides it altogether. */
  ambient: boolean;
  /** Line numbers in code blocks. `auto` follows the device: off on a phone, on elsewhere. */
  codeLines: CodeChoice;
  /** Colour theme of code blocks; `site` follows the page. */
  codeTheme: (typeof CODE_THEMES)[number];
};

/** A reader's choice for a code setting: leave it to the device, or force it on or off. */
export type CodeChoice = "auto" | "on" | "off";
export const CODE_CHOICES = ["auto", "on", "off"] as const;

/** Whether code line numbers show, given the reader's choice and whether the screen is a phone. */
export function codeLinesShown(choice: CodeChoice, phone: boolean): boolean {
  return choice === "auto" ? !phone : choice === "on";
}

export const PROSE_WIDTHS = ["narrow", "standard", "wide"] as const;
export const FONT_SCALES = ["xsmall", "small", "default", "large", "xlarge", "xxlarge"] as const;
/** Body faces: the site's sans, a serif, the mono, and Clear, which is Atkinson Hyperlegible (M345). */
export const FONT_FAMILIES = ["sans", "serif", "mono", "clear"] as const;
/** Two steps of extra spacing, drawn as 0, + and ++ in the Aa panel. */
export const SPACING_STEPS = ["normal", "wide", "wider"] as const;
export const LINE_SPACINGS = ["compact", "default", "relaxed"] as const;
export const PARAGRAPH_SPACINGS = ["tight", "normal", "airy"] as const;
/** Code colours (M275): the site's own, or a fixed light, dark or warm palette whatever the page is. */
export const CODE_THEMES = ["site", "light", "dark", "warm"] as const;
export const NOTE_PLACEMENTS = ["side", "hover", "end"] as const;
export const ZEN_PAGES = ["site", "night", "paper", "day"] as const;
/** The reading page's own colour outside Zen: the site's theme, or warm paper with brown ink (M86). */
export const PAGE_TONES = ["site", "sepia"] as const;

export const DEFAULT_READING_PREFS: ReadingPrefs = {
  proseWidth: "standard",
  fontScale: "default",
  fontFamily: "sans",
  letterSpacing: "normal",
  wordSpacing: "normal",
  lineSpacing: "default",
  paragraphSpacing: "normal",
  notes: "side",
  ligatures: true,
  focusMode: false,
  zenPage: "site",
  pageTone: "site",
  focusParagraph: true,
  hideImages: false,
  ambient: false,
  codeLines: "auto",
  codeTheme: "site",
};

/** What the owner chose for readers who have not chosen (set by the boot script). Absent on the server and in tests. */
function siteReadingDefaults(): Partial<ReadingPrefs> {
  return typeof window === "undefined" ? {} : (window.__siteReading ?? {});
}

function oneOf<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

/** Stored prefs from an older build, or edited by hand, fall back field by field to the defaults. */
export function parseReadingPrefs(raw: string | null): ReadingPrefs {
  const stored = storedRecord(raw);
  const d = { ...DEFAULT_READING_PREFS, ...siteReadingDefaults() };
  return {
    proseWidth: oneOf(PROSE_WIDTHS, stored.proseWidth, d.proseWidth),
    fontScale: oneOf(FONT_SCALES, stored.fontScale, d.fontScale),
    fontFamily: oneOf(FONT_FAMILIES, stored.fontFamily, d.fontFamily),
    letterSpacing: oneOf(SPACING_STEPS, stored.letterSpacing, d.letterSpacing),
    wordSpacing: oneOf(SPACING_STEPS, stored.wordSpacing, d.wordSpacing),
    lineSpacing: oneOf(LINE_SPACINGS, stored.lineSpacing, d.lineSpacing),
    paragraphSpacing: oneOf(PARAGRAPH_SPACINGS, stored.paragraphSpacing, d.paragraphSpacing),
    notes: oneOf(NOTE_PLACEMENTS, stored.notes, d.notes),
    ligatures: typeof stored.ligatures === "boolean" ? stored.ligatures : d.ligatures,
    focusMode: typeof stored.focusMode === "boolean" ? stored.focusMode : d.focusMode,
    zenPage: oneOf(ZEN_PAGES, stored.zenPage, d.zenPage),
    pageTone: oneOf(PAGE_TONES, stored.pageTone, d.pageTone),
    focusParagraph: typeof stored.focusParagraph === "boolean" ? stored.focusParagraph : d.focusParagraph,
    hideImages: typeof stored.hideImages === "boolean" ? stored.hideImages : d.hideImages,
    ambient: typeof stored.ambient === "boolean" ? stored.ambient : d.ambient,
    codeLines: oneOf(CODE_CHOICES, stored.codeLines, d.codeLines),
    codeTheme: oneOf(CODE_THEMES, stored.codeTheme, d.codeTheme),
  };
}

export function readReadingPrefs(): ReadingPrefs {
  if (typeof window === "undefined") return DEFAULT_READING_PREFS;
  try {
    return parseReadingPrefs(localStorage.getItem(READING_PREFS_KEY));
  } catch {
    return DEFAULT_READING_PREFS;
  }
}

export function writeReadingPrefs(prefs: Partial<ReadingPrefs>) {
  const next = { ...readReadingPrefs(), ...prefs };
  try {
    localStorage.setItem(READING_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Private windows can refuse storage; the change still applies to this page.
  }
  // A new size or font lays the whole text out again: what the reader was looking at stays where it was.
  const place = window.scrollY > 0 ? readersPlace() : null;
  applyReadingPrefs(next);
  if (place) holdPlace(place);
  window.dispatchEvent(new Event("reading-prefs-updated"));
}

/** Always-on by default — matches the always-on-unless-told-otherwise design
 *  of the grammar checker (harper-core, local, free — see docs/ARCHITECTURE.md
 *  ADR-025). A per-browser preference, not a site setting: whether the local
 *  grammar checker runs is about this editing session, not the published site. */
export function readGrammarCheckEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(GRAMMAR_CHECK_ENABLED_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

export function writeGrammarCheckEnabled(enabled: boolean) {
  localStorage.setItem(GRAMMAR_CHECK_ENABLED_KEY, enabled ? "1" : "0");
  window.dispatchEvent(new Event("grammar-check-enabled-changed"));
}

/** What the stylesheet reads from `html` by the same name. */
const ON_PAGE = ["proseWidth", "fontScale", "fontFamily", "letterSpacing", "wordSpacing", "lineSpacing", "paragraphSpacing", "notes", "codeLines", "codeTheme"] as const;

export function applyReadingPrefs(prefs = readReadingPrefs()) {
  // Writing one anew, even as it was, makes the browser restyle a long article; the boot script has written them all before the page shows.
  const root = document.documentElement;
  for (const key of ON_PAGE) if (root.dataset[key] !== prefs[key]) root.dataset[key] = prefs[key];
  root.classList.toggle("nolig", !prefs.ligatures);
  root.classList.toggle("focus-mode", prefs.focusMode);
  root.classList.toggle("focus-para", prefs.focusParagraph);
  root.classList.toggle("hide-images", prefs.hideImages);
  root.classList.toggle("ambient", prefs.ambient);
}

export type EditorAutosavePayload = {
  title: string;
  slug: string;
  summary: string;
  body: string;
  savedAt: number;
  /** The rest of what the editor keeps (`lib/editor/localCopy.ts`); absent in a copy written before it was. */
  tags?: string;
  topic?: string;
  coverImage?: string | null;
  coverAlt?: string;
  coverFocus?: CoverFocus | null;
  cover?: CoverSpec | null;
  seriesName?: string;
  seriesPart?: string;
  seriesLabel?: string;
};

export function readEditorAutosave(key: string): EditorAutosavePayload | null {
  try {
    const raw = localStorage.getItem(EDITOR_AUTOSAVE_PREFIX + key);
    return raw ? (JSON.parse(raw) as EditorAutosavePayload) : null;
  } catch {
    return null;
  }
}

export function writeEditorAutosave(key: string, payload: EditorAutosavePayload) {
  localStorage.setItem(EDITOR_AUTOSAVE_PREFIX + key, JSON.stringify(payload));
}

export function clearEditorAutosave(key: string) {
  localStorage.removeItem(EDITOR_AUTOSAVE_PREFIX + key);
}
