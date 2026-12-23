/**
 * What "Find in draft" asks the server and how an answer becomes a reference row (AGENT-PLAN §65.1, R1).
 * A paper, package or bare address is looked up where it lives; the draft's own words (a link's text, an
 * RFC number) need no lookup. An answer that is not "found" never invents a title: the row falls back to
 * what the draft itself said, and the status says it could not be checked.
 */
import { plural } from "./plural";
import { canonicalAddress, guessKind, type DetectedReference } from "./referenceDetect";
import { blankReference, REFERENCE_LIMITS, type ReferenceDraft, type ReferenceKind } from "./references";
import type { TextQuote } from "./textQuote";

export type LookupSource = "page" | "arxiv" | "doi" | "crate" | "npm" | "title";

export interface LookupItem {
  key: string;
  source: LookupSource;
  value: string;
}

export type LookupStatus = "found" | "not_found" | "blocked" | "unavailable";

export interface LookupAnswer {
  key: string;
  status: LookupStatus;
  title: string;
  author: string;
  url: string | null;
  note: string;
  /** The newest stable release of a crate or npm package; `null` for anything else. */
  version: string | null;
}

/** Most items one request may carry (the server refuses more). */
export const LOOKUP_BATCH = 10;

/** What to ask the server for this detected entry, or `null` when it needs no lookup. */
export function lookupItemFor(reference: DetectedReference, key: string): LookupItem | null {
  switch (reference.verify) {
    case "none":
      return null;
    case "fetch-title":
      return reference.url ? { key, source: "page", value: reference.url } : null;
    case "paper.lookup": {
      if (!reference.url) return null;
      if (reference.origin === "arxiv") return { key, source: "arxiv", value: reference.url.replace(/^.*\/abs\//, "") };
      if (reference.origin === "doi") return { key, source: "doi", value: reference.url.replace(/^https:\/\/doi\.org\//, "") };
      return null;
    }
    case "package.info":
      return { key, source: reference.ecosystem === "crates" ? "crate" : "npm", value: reference.title };
    case "title.lookup":
      return { key, source: "title", value: reference.title };
  }
}

/** Whether a lookup resolved to something the post already lists, so it should not be offered again. */
export function resolvesToListed(answer: LookupAnswer, listed: { url: string }[]): boolean {
  if (answer.status !== "found" || !answer.url) return false;
  const address = canonicalAddress(answer.url);
  return listed.some((reference) => reference.url && canonicalAddress(reference.url) === address);
}

/** Splits items into requests the server will accept. */
export function inBatches<T>(items: T[], size: number = LOOKUP_BATCH): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < items.length; start += size) batches.push(items.slice(start, start + size));
  return batches;
}

/** The short line under a found entry: what will happen to it, or what the lookup said. */
export function statusLabel(reference: DetectedReference, answer: LookupAnswer | "asking" | undefined): { text: string; tone: "ok" | "warn" | "dim" } {
  if (answer === "asking") return { text: "looking up…", tone: "dim" };
  if (answer) {
    switch (answer.status) {
      case "found":
        return { text: "found", tone: "ok" };
      case "not_found":
        return { text: reference.verify === "title.lookup" ? "no work with that title, add its address" : "not found there", tone: "warn" };
      case "blocked":
        return { text: "site asks not to be read", tone: "warn" };
      case "unavailable":
        return { text: "could not check", tone: "warn" };
    }
  }
  if (reference.verify === "none") return { text: "no check needed", tone: "ok" };
  if (reference.verify === "fetch-title") return { text: "title from page", tone: "dim" };
  if (reference.verify === "paper.lookup") return { text: "will look up", tone: "dim" };
  if (reference.verify === "title.lookup") return { text: "look for the work", tone: "dim" };
  return { text: reference.ecosystem === "crates" ? "check on crates.io" : "check on npm", tone: "dim" };
}

/** What to call a detected entry before any lookup: its own title, or the identifier the draft gave. */
export function foundName(reference: DetectedReference): string {
  if (reference.title) return reference.title;
  const arxiv = /arxiv\.org\/abs\/(.+)$/.exec(reference.url ?? "");
  if (reference.origin === "arxiv" && arxiv) return `arXiv ${arxiv[1]}`;
  if (reference.origin === "doi") return `DOI ${(reference.url ?? "").replace(/^https:\/\/doi\.org\//, "")}`;
  return reference.url ?? "";
}

const clip = (value: string, limit: number) => (value.length > limit ? `${value.slice(0, limit - 1)}…` : value);

/** The reference row to add for a detected entry, using the server's answer where it found one. */
export function draftFromFound(reference: DetectedReference, answer?: LookupAnswer | "asking"): ReferenceDraft {
  const found = answer && answer !== "asking" && answer.status === "found" ? answer : null;
  const url = found?.url ?? reference.url ?? "";
  return {
    ...blankReference(),
    // A named source ("according to X") has no kind until what it resolved to says so.
    kind: reference.origin === "mention" && found?.url ? guessKind(found.url) : reference.kind,
    title: clip(found?.title || foundName(reference), REFERENCE_LIMITS.title),
    url: clip(url, REFERENCE_LIMITS.url),
    author: clip(found?.author ?? "", REFERENCE_LIMITS.author),
    // A page's note is its own advertising, not why it is listed here.
    note: reference.verify === "package.info" ? clip(found?.note ?? "", REFERENCE_LIMITS.note) : "",
  };
}

export interface Suggested {
  title: string;
  author: string;
  url: string;
  year: number | null;
  source: string;
  /** What the reference list files it under: papers and RFCs are papers, documentation is an article, a talk is a video. */
  kind: ReferenceKind;
  /** The index's own summary (an RFC's abstract, a documentation page's first lines), when it has one. */
  summary?: string;
  /** `checked`: the page was opened and its title matches. `paywalled`: it needs a subscription, so the title could not be read. */
  verification?: "checked" | "paywalled";
  /** What it gives the post, written by the model; absent when no model wrote it. */
  why?: string;
  /** The words of the post it supports, copied from the draft. */
  quote?: string;
  /** The ¶ of the draft that holds the quote. */
  paragraph?: number;
}

export interface Suggestions {
  results: Suggested[];
  searched: string[];
  failed: string[];
  /** Distinct results the indexes returned before anything was checked. */
  found: number;
  kept: number;
  budget: { used: number; limit: number };
  model_line: boolean;
  model_note: string | null;
}

/** A top-level block of the draft as the server is told about it. */
export interface DraftParagraph {
  n: number;
  text: string;
}

/** The header line under a search: what was asked, how many results survived the checks, and the day's budget. */
export function searchSummary(suggestions: Suggestions): string {
  const asked = suggestions.searched.filter((name) => !suggestions.failed.includes(name)).join(", ") || "nothing";
  const failed = suggestions.failed.length ? ` (${suggestions.failed.join(" and ")} did not answer)` : "";
  const { used, limit } = suggestions.budget;
  return `Searched ${asked}${failed} · ${plural(suggestions.kept, "result")} kept of ${suggestions.found} · budget ${used} of ${limit} searches today`;
}

const QUERY_TAGS = 2;
const QUERY_LIMIT = 200;

/** What to search for: the post's title and its first tags, the words that say what it is about. */
export function suggestionQuery(title: string, tags: string[]): string {
  const query = [title.trim(), ...tags.slice(0, QUERY_TAGS)].filter(Boolean).join(" ").replace(/\s+/g, " ");
  return query.length > QUERY_LIMIT ? query.slice(0, query.lastIndexOf(" ", QUERY_LIMIT) || QUERY_LIMIT) : query;
}

/** Drops what the post already lists (under any spelling of the address), what was dismissed, and repeats across indexes. */
export function newSuggestions(results: Suggested[], listed: { url: string }[], dismissed: Set<string>): Suggested[] {
  const seen = new Set([...listed.map((reference) => canonicalAddress(reference.url)), ...dismissed]);
  return results.filter((result) => {
    const key = canonicalAddress(result.url);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The row to add for a suggestion, optionally tied to the passage it supports. */
export function draftFromSuggestion(suggestion: Suggested, cite: TextQuote | null = null): ReferenceDraft {
  return {
    ...blankReference(),
    kind: suggestion.kind,
    title: clip(suggestion.title, REFERENCE_LIMITS.title),
    url: clip(suggestion.url, REFERENCE_LIMITS.url),
    author: clip(suggestion.author, REFERENCE_LIMITS.author),
    note: clip(suggestion.summary ?? "", REFERENCE_LIMITS.note),
    cite,
  };
}
