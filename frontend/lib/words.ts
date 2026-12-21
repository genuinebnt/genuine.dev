import { DEFAULT_SITE_WORDS, type SiteWords } from "./siteFeatures";

let current: SiteWords = DEFAULT_SITE_WORDS;

/**
 * Hands over the owner's names for the sections (Settings → Features and words) so the header, the tabs and the page titles
 * all say the same thing. The root layout sets it on the server and `WordsBoot` in the browser, before anything renders a name.
 */
export function setWords(words: SiteWords): void {
  current = { ...DEFAULT_SITE_WORDS, ...words };
}

/** The owner's name for a section, or the built-in one while none is set. */
export function word(key: keyof SiteWords): string {
  return current[key];
}
