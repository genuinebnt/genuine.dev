"use client";

import type { SiteWords } from "../lib/siteFeatures";
import { setWords } from "../lib/words";

/** The browser's copy of the owner's section names; set during render, like the time settings, so the first paint uses them. */
export default function WordsBoot({ words }: { words: SiteWords }) {
  setWords(words);
  return null;
}
