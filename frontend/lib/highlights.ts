/**
 * Highlights and notes (ReaderPlus board), kept in this reader's browser only. A highlight
 * is anchored to its block (¶ index among the article's blocks), the quoted text and where
 * in the block it started, so it can be found again after a reload and survives small
 * edits elsewhere in the block. Parsing, finding and exporting are pure and tested.
 */

import { useEffect, useState } from "react";
import { formatDay, DAY_MS } from "./dates";

export const HIGHLIGHTS_EVENT = "highlights-changed";
const STORAGE_KEY = "highlights";

export const HIGHLIGHT_COLOURS = ["y", "v", "g"] as const;
export type HighlightColour = (typeof HIGHLIGHT_COLOURS)[number];

export type Highlight = {
  id: string;
  slug: string;
  title: string;
  href: string;
  /** Index of the block among the article's blocks; shown to the reader as ¶ (1-based). */
  block: number;
  quote: string;
  /** Where the quote started in the block's text, to tell repeats apart. */
  offset: number;
  colour: HighlightColour;
  note: string;
  /** ISO time it was made. */
  at: string;
};

const isString = (v: unknown): v is string => typeof v === "string";
const isIndex = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** The stored list, dropping any entry that isn't a whole highlight. */
export function parseHighlights(raw: string | null): Highlight[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((h): h is Highlight => {
    if (!h || typeof h !== "object") return false;
    const c = h as Record<string, unknown>;
    return (
      isString(c.id) && isString(c.slug) && isString(c.title) && isString(c.href) && isIndex(c.block) &&
      isString(c.quote) && c.quote.length > 0 && isIndex(c.offset) && isString(c.note) && isString(c.at) &&
      HIGHLIGHT_COLOURS.includes(c.colour as HighlightColour)
    );
  });
}

/**
 * Where `quote` sits in `text`: the occurrence nearest `hint` (the remembered start), or
 * −1 when the block no longer contains it.
 */
export function locateQuote(text: string, quote: string, hint: number): number {
  let best = -1;
  for (let at = text.indexOf(quote); at !== -1; at = text.indexOf(quote, at + 1)) {
    if (best === -1 || Math.abs(at - hint) < Math.abs(best - hint)) best = at;
  }
  return best;
}

/** The reader's highlights as Markdown, page by page in the order they were made. */
export function highlightsMarkdown(list: Highlight[]): string {
  const pages = new Map<string, Highlight[]>();
  for (const h of [...list].sort((a, b) => a.at.localeCompare(b.at))) {
    pages.set(h.href, [...(pages.get(h.href) ?? []), h]);
  }
  const sections = [...pages.values()].map((items) => {
    const quotes = items.map((h) => {
      const quote = `> ${h.quote.replace(/\n/g, "\n> ")}`;
      return h.note.trim() ? `${quote}\n\n${h.note.trim()}` : quote;
    });
    return [`## [${items[0].title}](${items[0].href})`, ...quotes].join("\n\n");
  });
  return `# My highlights\n\n${sections.join("\n\n")}\n`;
}

/** "today", "yesterday", else a short date ("27 Oct"), as the board labels them. */
export function dayLabel(at: string, now: Date): string {
  const then = new Date(at);
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(then)) / DAY_MS);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return formatDay(then, { local: true });
}

export function readHighlights(): Highlight[] {
  try {
    return parseHighlights(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

function store(list: Highlight[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(HIGHLIGHTS_EVENT));
}

export function addHighlight(highlight: Omit<Highlight, "id" | "at" | "note">): Highlight {
  const made: Highlight = { ...highlight, id: crypto.randomUUID(), at: new Date().toISOString(), note: "" };
  store([...readHighlights(), made]);
  return made;
}

export function updateHighlight(id: string, patch: Partial<Pick<Highlight, "note" | "colour">>) {
  store(readHighlights().map((h) => (h.id === id ? { ...h, ...patch } : h)));
}

export function removeHighlight(id: string) {
  store(readHighlights().filter((h) => h.id !== id));
}

/** Every highlight, kept current across tabs. Empty on the server and the first render. */
export function useHighlights(): Highlight[] {
  const [list, setList] = useState<Highlight[]>([]);
  useEffect(() => {
    const sync = () => setList(readHighlights());
    const syncOtherTab = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) sync();
    };
    sync();
    window.addEventListener(HIGHLIGHTS_EVENT, sync);
    window.addEventListener("storage", syncOtherTab);
    return () => {
      window.removeEventListener(HIGHLIGHTS_EVENT, sync);
      window.removeEventListener("storage", syncOtherTab);
    };
  }, []);
  return list;
}
