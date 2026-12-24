/**
 * Reading the finished page as assistive technology does (docs/AGENT-PLAN.md §34 W21). The renderer's audit reads the source and
 * cannot see a computed colour or the name a browser gives a control, so the site's own post page, in a frame of the owner's
 * browser, is held to axe's WCAG 2.2 A and AA rules at a phone's and a desktop's width, in light and in dark.
 */

import type { PreviewTheme } from "./draftPreview";

export type ReaderView = { theme: PreviewTheme; width: number };

const PHONE_WIDTH = 390;
const DESKTOP_WIDTH = 1180;

/** Every page the post is read on; the first is the one most findings show on. */
export const READER_VIEWS: readonly ReaderView[] = [
  { theme: "light", width: PHONE_WIDTH },
  { theme: "dark", width: PHONE_WIDTH },
  { theme: "light", width: DESKTOP_WIDTH },
  { theme: "dark", width: DESKTOP_WIDTH },
];

/** The editor asks the frame to read the page it shows. */
export type ReadPageMessage = { type: "read-page"; round: number };

/** One thing that would stop a reader, as the frame found it. */
export type PageProblem = {
  rule: string;
  /** What is wrong, in axe's words. */
  title: string;
  /** Words of the post beside it, which name the place to the writer and to `placeOf`. */
  words: string;
};

export type PageReadMessage = { type: "page-read"; round: number; problems: PageProblem[] } | { type: "page-read"; round: number; failed: true };

export type FoundProblem = PageProblem & { views: ReaderView[] };

const fields = (data: unknown) => (typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {});
export const isReadPage = (data: unknown): data is ReadPageMessage => fields(data).type === "read-page";
export const isPageRead = (data: unknown): data is PageReadMessage => fields(data).type === "page-read";

/** `problems` of one view added to what the views before it found; a problem at the same words is one problem seen twice. */
export function withView(found: readonly FoundProblem[], view: ReaderView, problems: readonly PageProblem[]): FoundProblem[] {
  const all = found.map((problem) => ({ ...problem, views: [...problem.views] }));
  for (const problem of problems) {
    const known = all.find((other) => other.rule === problem.rule && other.words === problem.words);
    if (!known) all.push({ ...problem, views: [view] });
    else if (!known.views.includes(view)) known.views.push(view);
  }
  return all;
}

/** Where a problem shows, when that is not everywhere: "in dark", "on a phone", "in dark, on a phone". */
export function whereSeen(views: readonly ReaderView[]): string {
  const only = <T,>(pick: (view: ReaderView) => T): T | null => (views.every((view) => pick(view) === pick(views[0])) ? pick(views[0]) : null);
  const theme = only((view) => view.theme);
  const width = only((view) => view.width);
  return [theme && `in ${theme}`, width && (width === PHONE_WIDTH ? "on a phone" : "on a wide screen")].filter(Boolean).join(", ");
}

const WORDS_MAX = 60;

/** The words that place `element` for the writer: its own, or those of the nearest thing around it that has any. */
export function wordsAt(element: Element, within: Element): string {
  for (let at: Element | null = element; at && at !== within; at = at.parentElement) {
    // One text node, because the editor finds a place by text that runs unbroken in one block.
    const walker = document.createTreeWalker(at, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent?.replace(/\s+/g, " ").trim() ?? "";
      if (/[\p{L}\p{N}]{3}/u.test(text) && !walker.currentNode.parentElement?.closest("style, script")) return text.slice(0, WORDS_MAX).trim();
    }
  }
  return "";
}
