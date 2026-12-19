/**
 * Reviewing a whole draft: each section is asked about on its own request, a couple at a time, and
 * every finding is placed in the editor by its exact words. Nothing here touches the document until
 * a finding is accepted.
 */

import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";
import type { ReviewFinding, ReviewSection } from "../admin/client";
import { findMatches, replaceMatches, type FindMatch, type FindOptions } from "./find";

/** Sections asked at once: two keeps a free provider key inside its per-minute limits. */
export const REVIEW_CONCURRENCY = 2;

export type ReviewItem = {
  id: number;
  /** 1-based number of the section it came from. */
  section: number;
  heading: string;
  /** Where the finding came from: the renderer's own checks need no model. */
  source: "renderer" | "model";
  finding: ReviewFinding;
  state: "open" | "accepted" | "dismissed";
};

export type SectionState = "waiting" | "reading" | "done" | "failed";

export type ReviewRun = {
  sections: { heading: string; state: SectionState }[];
  items: ReviewItem[];
};

const options = (quote: string): FindOptions => ({ query: quote, caseSensitive: true, wholeWord: false, regex: false });

/** Where a finding's words are now; the first match after `after` (the section's heading), else the first anywhere. */
export function locate(doc: Node, quote: string, after = 0): FindMatch | null {
  const { matches } = findMatches(doc, options(quote));
  return matches.find((match) => match.from >= after) ?? matches[0] ?? null;
}

/** Where a section starts in the document: its heading's text, or 0 before the first heading. */
export function sectionStart(doc: Node, heading: string): number {
  if (!heading) return 0;
  let found = 0;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (node.type.name === "heading" && node.textContent.trim() === heading) {
      found = pos;
      return false;
    }
    return true;
  });
  return found;
}

/** Puts `replacement` where the finding's words are, in `tr`. Returns false when the words are not there any more. */
export function applyFinding(tr: Transaction, item: ReviewItem, after = 0): boolean {
  const { replacement, quote } = item.finding;
  if (replacement === null) return false;
  const match = locate(tr.doc, quote, after);
  if (!match) return false;
  replaceMatches(tr, [match], options(quote), replacement);
  return true;
}

/** Findings of the renderer, then the model's, with the worst first inside a section. */
const SEVERITY_ORDER = { error: 0, warn: 1, nit: 2 } as const;
export function ordered(items: ReviewItem[]): ReviewItem[] {
  return [...items].sort(
    (a, b) =>
      a.section - b.section ||
      Number(a.source === "model") - Number(b.source === "model") ||
      SEVERITY_ORDER[a.finding.severity] - SEVERITY_ORDER[b.finding.severity],
  );
}

type Deps = {
  sections: ReviewSection[];
  ask: (section: ReviewSection) => Promise<ReviewFinding[]>;
  /** Called after every change so the card can draw it. */
  onChange: (run: ReviewRun) => void;
  signal: AbortSignal;
  /** Sections to read; all of them when omitted (used to read a failed one again). */
  only?: number[];
  start?: ReviewRun;
};

/**
 * Reads the sections, `REVIEW_CONCURRENCY` at a time, adding findings as they arrive. A section that
 * fails is marked failed and the rest carry on, so one rate-limited section never loses the others.
 */
export async function runReview({ sections, ask, onChange, signal, only, start }: Deps): Promise<ReviewRun> {
  let nextId = (start?.items.reduce((max, item) => Math.max(max, item.id), 0) ?? 0) + 1;
  const run: ReviewRun = start
    ? { sections: start.sections.map((s) => ({ ...s })), items: [...start.items] }
    : { sections: sections.map((s) => ({ heading: s.heading, state: "waiting" as SectionState })), items: [] };
  const queue = (only ?? sections.map((_, index) => index)).filter((index) => index >= 0 && index < sections.length);
  for (const index of queue) run.sections[index].state = "waiting";
  // Drop the earlier findings of a section that is read again, except what the author already acted on.
  run.items = run.items.filter((item) => !queue.includes(item.section - 1) || item.state !== "open");

  const publish = () => onChange({ sections: run.sections.map((s) => ({ ...s })), items: [...run.items] });
  const push = (index: number, source: ReviewItem["source"], findings: ReviewFinding[]) => {
    for (const finding of findings) {
      run.items.push({ id: nextId++, section: index + 1, heading: sections[index].heading, source, finding, state: "open" });
    }
  };

  // The renderer's checks need no model, so they are there from the start.
  for (const index of queue) push(index, "renderer", sections[index].checks);
  publish();

  const worker = async () => {
    for (let index = queue.shift(); index !== undefined; index = queue.shift()) {
      if (signal.aborted) return;
      run.sections[index].state = "reading";
      publish();
      try {
        const findings = await ask(sections[index]);
        if (signal.aborted) {
          run.sections[index].state = "waiting";
        } else {
          push(index, "model", findings);
          // A model finding that carries a fix for the same words replaces the renderer's bare complaint.
          const fixes = findings.filter((f) => f.replacement !== null).map((f) => f.quote);
          run.items = run.items.filter(
            (item) => !(item.source === "renderer" && item.section === index + 1 && item.state === "open" && fixes.some((quote) => quote.includes(item.finding.quote))),
          );
          run.sections[index].state = "done";
        }
      } catch {
        run.sections[index].state = signal.aborted ? "waiting" : "failed";
      }
      publish();
    }
  };
  await Promise.all(Array.from({ length: REVIEW_CONCURRENCY }, worker));
  return run;
}
