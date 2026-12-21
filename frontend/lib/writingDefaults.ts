import { authed } from "./admin/client";

/** What a new post starts with and how the editor saves it. Mirrors `backend/src/domain/writing_defaults.rs`. */
export type Autosave = "2.5" | "5" | "10";

/** The dictionaries the editor can underline with; `off` leaves spellcheck out of the editor. */
export type SpellcheckLanguage = "off" | "en-US" | "en-GB" | "en-IN" | "de" | "fr" | "es";

export const SPELLCHECK_LANGUAGES: { value: SpellcheckLanguage; label: string }[] = [
  { value: "off", label: "Off" },
  { value: "en-US", label: "English (US)" },
  { value: "en-GB", label: "English (UK)" },
  { value: "en-IN", label: "English (India)" },
  { value: "de", label: "Deutsch" },
  { value: "fr", label: "Français" },
  { value: "es", label: "Español" },
];

export type WritingDefaults = {
  /** A topic key a new post starts in, or `null`. */
  default_topic: string | null;
  /** Markdown a new post's body starts with; empty starts blank. */
  new_post_template: string;
  autosave: Autosave;
  /** Straight quotes become curly as the owner types. */
  smart_quotes: boolean;
  spellcheck_language: SpellcheckLanguage;
};

export const DEFAULT_WRITING_DEFAULTS: WritingDefaults = { default_topic: null, new_post_template: "", autosave: "2.5", smart_quotes: false, spellcheck_language: "off" };

export const TEMPLATE_LIMIT = 4000;

/** The attributes the editor's text area gets: the browser spellchecks in `lang` only when a language is chosen. */
export function spellcheckAttributes(language: SpellcheckLanguage): { spellcheck: "true" | "false"; lang?: string } {
  return language === "off" ? { spellcheck: "false" } : { spellcheck: "true", lang: language };
}

/** Seconds as the editor's timer wants them. */
export const autosaveMs = (autosave: Autosave): number => Number(autosave) * 1000;

export async function fetchWritingDefaults(): Promise<WritingDefaults> {
  return { ...DEFAULT_WRITING_DEFAULTS, ...((await (await authed("/api/admin/writing-defaults")).json()) as Partial<WritingDefaults>) };
}

/** Rejects with the server's reason (a topic key that is not one, a template that is too long). */
export async function saveWritingDefaults(defaults: WritingDefaults): Promise<void> {
  await authed("/api/admin/writing-defaults", { method: "PUT", body: JSON.stringify(defaults) });
}
