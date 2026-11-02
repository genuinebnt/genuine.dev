/**
 * The "On this page" group of the ⌘K palette: the headings of the post or wiki page being read,
 * each a command that scrolls there, the same way the contents rail and J/K do.
 */

import type { Command } from "./palette";

export type PageHeading = { id: string; text: string; level: number };

/** Sections deeper than this are noise in a palette; the contents rail shows them. */
const DEEPEST_LEVEL = 3;

/** Headings with an anchor inside the reading column, in document order. */
export function readPageHeadings(root: ParentNode = document): PageHeading[] {
  const found = root.querySelectorAll<HTMLElement>("#reading-target :is(h2, h3)[id]");
  return [...found]
    .map((el) => ({ id: el.id, text: el.textContent?.trim() ?? "", level: Number(el.tagName[1]) }))
    .filter((heading) => heading.text && heading.level <= DEEPEST_LEVEL);
}

/** Scrolls to a heading and moves focus there so a keyboard reader carries on from it. */
export function jumpToHeading(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  history.replaceState(null, "", `#${id}`);
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
  el.focus({ preventScroll: true });
}

export function headingCommands(headings: PageHeading[], jump: (id: string) => void = jumpToHeading): Command[] {
  return headings.map((heading) => ({
    id: `heading-${heading.id}`,
    section: "headings",
    label: heading.text,
    sub: heading.level === 3 ? "subsection" : "section",
    run: () => jump(heading.id),
  }));
}
