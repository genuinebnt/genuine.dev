import { DEFAULT_READING_PREFS, type ReadingPrefs } from "./siteExtras";

/**
 * Reading presets (M296): an Aa combination saved under a name ("Night code", "Long read") and switched to in
 * one tap. A preset holds how the page looks, not what is open: Zen and Ambient are left out.
 */
export const PRESET_KEYS = [
  "proseWidth",
  "fontScale",
  "fontFamily",
  "letterSpacing",
  "wordSpacing",
  "lineSpacing",
  "paragraphSpacing",
  "notes",
  "ligatures",
  "pageTone",
  "zenPage",
  "codeTheme",
] as const satisfies readonly (keyof ReadingPrefs)[];

export type PresetValues = Pick<ReadingPrefs, (typeof PRESET_KEYS)[number]>;
export type ReadingPreset = { name: string; values: PresetValues };

export const PRESETS_KEY = "readingPresets";
export const MAX_PRESETS = 8;
export const MAX_NAME_LENGTH = 24;

/** The part of the current prefs a preset keeps. */
export function presetValues(prefs: ReadingPrefs): PresetValues {
  const values = {} as Record<string, unknown>;
  for (const key of PRESET_KEYS) values[key] = prefs[key];
  return values as PresetValues;
}

/** Whether the reader's current Aa settings are exactly this preset. */
export function presetMatches(prefs: ReadingPrefs, preset: ReadingPreset): boolean {
  return PRESET_KEYS.every((key) => prefs[key] === preset.values[key]);
}

/** Adds a preset, or replaces the one with the same name (case aside); the oldest goes when the list is full. */
export function withPreset(presets: ReadingPreset[], name: string, prefs: ReadingPrefs): ReadingPreset[] {
  const clean = name.trim().slice(0, MAX_NAME_LENGTH);
  if (!clean) return presets;
  const entry = { name: clean, values: presetValues(prefs) };
  const rest = presets.filter((p) => p.name.toLowerCase() !== clean.toLowerCase());
  return [...rest, entry].slice(-MAX_PRESETS);
}

export function withoutPreset(presets: ReadingPreset[], name: string): ReadingPreset[] {
  return presets.filter((p) => p.name !== name);
}

/** What a preset saved before a setting existed says about it: the setting's default, so the preset still matches and applies. */
function withDefaults(preset: ReadingPreset): ReadingPreset {
  const values = { ...preset.values } as Record<string, unknown>;
  for (const key of PRESET_KEYS) values[key] ??= DEFAULT_READING_PREFS[key];
  return { ...preset, values: values as PresetValues };
}

/** Stored presets from an older build or edited by hand: anything unreadable is dropped. */
export function parsePresets(raw: string | null): ReadingPreset[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is ReadingPreset => !!p && typeof p.name === "string" && !!p.values && typeof p.values === "object")
      .slice(0, MAX_PRESETS)
      .map(withDefaults);
  } catch {
    return [];
  }
}

export function readPresets(): ReadingPreset[] {
  if (typeof window === "undefined") return [];
  try {
    return parsePresets(localStorage.getItem(PRESETS_KEY));
  } catch {
    return [];
  }
}

export function writePresets(presets: ReadingPreset[]) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Private windows can refuse storage; the list still shows for this visit.
  }
  window.dispatchEvent(new Event("reading-presets-updated"));
}
