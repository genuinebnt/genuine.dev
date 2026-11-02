/**
 * What stands between the document and publishing it: the Checks tab, the status bar's count
 * and the publish dialog's checklist all come from here.
 *
 * Everything is read from the editor's document and the WASM renderer's output for it, so the
 * checks are the renderer's own view (a wikilink is broken exactly when the site would show it
 * as broken), not a second parser's guess.
 */

import type { Node } from "@tiptap/pm/model";
import type { LinkState } from "../admin/client";
import type { Rendered } from "./renderWasm";
import { soleImage } from "./blocks";

export type CheckSeverity = "error" | "warning" | "note";

export type CheckAction =
  | { kind: "writeAlt"; pos: number }
  | { kind: "createPage"; target: string }
  | { kind: "fixHeading"; pos: number; level: number }
  | { kind: "editField"; field: "title" | "slug" | "summary" | "topic" | "coverart" }
  /** A renderer diagnostic names a Markdown line; it opens there in the Markdown view. */
  | { kind: "showLine"; line: number };

export type Check = {
  id: string;
  severity: CheckSeverity;
  title: string;
  detail: string;
  /** The button's words, e.g. "fix", and what it does. */
  action: { label: string; ai: boolean; run: CheckAction } | null;
};

export type CheckInput = {
  doc: Node;
  title: string;
  slug: string;
  summary: string;
  topic: string;
  /** True once the author has chosen a cover animation; otherwise the topic's own is used. */
  hasCoverAnimation: boolean;
  kind: string;
  slugTaken: boolean;
  rendered: Rendered | null;
  /** What the server last learned about each outbound link, by URL; absent until it has answered. */
  linkStates?: Record<string, LinkState>;
};

export type DocumentStats = {
  words: number;
  readingMinutes: number;
  links: number;
  brokenLinks: number;
};

const SUMMARY_LIMIT = 160;
const TITLE_LIMIT = 70;
const LONG_PARAGRAPH_WORDS = 150;
const LONG_SENTENCE_WORDS = 45;
const HEADINGLESS_WORDS = 800;
const VAGUE_LINK_TEXT = /^(here|click here|this|link|read more|more)$/i;

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;
const longestSentence = (text: string) => Math.max(0, ...text.split(/(?<=[.!?])\s+/).map(wordsIn));

/** Outbound links the server can check, once each, in document order. */
export function outboundLinks(doc: Node, cap = 40): string[] {
  const found = new Set<string>();
  doc.descendants((node) => {
    for (const mark of node.marks) {
      const href = mark.type.name === "link" ? String(mark.attrs.href ?? "") : "";
      if (/^https?:\/\//i.test(href)) found.add(href);
    }
    return true;
  });
  return [...found].slice(0, cap);
}

/** The check for a link the server found gone, silent or off-limits; null for a healthy or unchecked one. */
export function deadLinkCheck(block: number, href: string, state: LinkState | undefined): Omit<Check, "id"> | null {
  const where = `Block ${block} · ${href}`;
  switch (state) {
    case "broken":
      return { severity: "error", title: "Link is gone", detail: `${where} returns 404 or 410`, action: null };
    case "timeout":
      return { severity: "warning", title: "Link didn't answer", detail: `${where} timed out after 10 s`, action: null };
    case "unreachable":
      return { severity: "warning", title: "Link couldn't be reached", detail: `${where} (no connection)`, action: null };
    case "refused":
      return { severity: "note", title: "Link points at a private address", detail: `${where}. It was not fetched, and readers can't open it either.`, action: null };
    default:
      return null;
  }
}

export function runChecks(input: CheckInput): Check[] {
  const checks: Check[] = [];
  const add = (check: Check) => checks.push(check);

  if (!input.title.trim()) {
    add({ id: "title", severity: "error", title: "No title", detail: "Readers and search see the title first", action: { label: "add", ai: false, run: { kind: "editField", field: "title" } } });
  }
  if (input.slugTaken) {
    add({ id: "slug", severity: "error", title: "Slug is taken", detail: `/${input.slug} belongs to another page`, action: { label: "change", ai: false, run: { kind: "editField", field: "slug" } } });
  }
  if (!input.summary.trim()) {
    add({ id: "summary", severity: "warning", title: "No summary", detail: "Shown in lists, feeds and search results", action: { label: "✦ write", ai: true, run: { kind: "editField", field: "summary" } } });
  } else if (input.summary.length > SUMMARY_LIMIT) {
    add({ id: "summary", severity: "note", title: "Summary is long", detail: `${input.summary.length} of ${SUMMARY_LIMIT} characters; search cuts the rest`, action: { label: "edit", ai: false, run: { kind: "editField", field: "summary" } } });
  }
  if (input.kind === "post" && !input.topic) {
    add({ id: "topic", severity: "note", title: "No topic", detail: "The post won't appear on a topic page", action: { label: "pick", ai: false, run: { kind: "editField", field: "topic" } } });
  }

  if (input.kind === "post" && !input.hasCoverAnimation) {
    add({ id: "cover-animation", severity: "note", title: "Using the topic's cover animation", detail: "Pick one that fits this article's idea", action: { label: "choose", ai: false, run: { kind: "editField", field: "coverart" } } });
  }

  if (input.title.length > TITLE_LIMIT) {
    add({ id: "title-long", severity: "note", title: "Title is long", detail: `${input.title.length} of ${TITLE_LIMIT} characters; search results cut the rest`, action: { label: "edit", ai: false, run: { kind: "editField", field: "title" } } });
  }

  let block = 0;
  let previousLevel = 0;
  let headings = 0;
  input.doc.forEach((node, pos) => {
    block += 1;
    const image = soleImage(node);
    if (image && !String(image.attrs.alt ?? "").trim()) {
      const name = String(image.attrs.src ?? "").split("/").pop() ?? "image";
      add({ id: `alt-${pos}`, severity: "error", title: "Image has no alt text", detail: `Block ${block} · "${name}"`, action: { label: "✦ write", ai: true, run: { kind: "writeAlt", pos: pos + 1 } } });
    }
    if (node.type.name === "paragraph") {
      const text = node.textContent;
      if (wordsIn(text) > LONG_PARAGRAPH_WORDS) {
        add({ id: `wall-${pos}`, severity: "note", title: "Wall of text", detail: `Block ${block} runs ${wordsIn(text)} words; split it or add a subheading`, action: null });
      } else if (longestSentence(text) > LONG_SENTENCE_WORDS) {
        add({ id: `sentence-${pos}`, severity: "note", title: "Very long sentence", detail: `Block ${block} has a ${longestSentence(text)}-word sentence`, action: null });
      }
    }
    node.descendants((child) => {
      const link = child.marks.find((mark) => mark.type.name === "link");
      if (!link) return;
      const href = String(link.attrs.href ?? "");
      if (href.startsWith("http://")) {
        add({ id: `insecure-${pos}-${href}`, severity: "warning", title: "Link isn't https", detail: `Block ${block} · ${href}`, action: null });
      }
      const dead = deadLinkCheck(block, href, input.linkStates?.[href]);
      if (dead) add({ ...dead, id: `dead-${pos}-${href}` });
      if (VAGUE_LINK_TEXT.test((child.text ?? "").trim())) {
        add({ id: `vague-${pos}-${href}`, severity: "note", title: "Link text says nothing", detail: `Block ${block} · "${child.text}" → ${href}; screen readers read links out of context`, action: null });
      }
    });
    if (node.type.name === "heading") {
      headings += 1;
      const level = Number(node.attrs.level);
      // The page title is the H1, so the body's first heading may start at H2.
      const allowed = Math.max(previousLevel, 1) + 1;
      if (level > allowed) {
        add({ id: `heading-${pos}`, severity: "note", title: `H${previousLevel || 1} → H${level}`, detail: `Block ${block} skips a level`, action: { label: "fix", ai: false, run: { kind: "fixHeading", pos, level: allowed } } });
      }
      previousLevel = level;
    }
  });

  if (headings === 0 && wordsIn(input.doc.textContent) > HEADINGLESS_WORDS) {
    add({ id: "no-headings", severity: "note", title: "No headings", detail: "A long post reads better with subheadings, and the outline needs them", action: null });
  }

  const seen = new Set<string>();
  for (const link of input.rendered?.links ?? []) {
    if (link.resolved || seen.has(link.target)) continue;
    seen.add(link.target);
    add({ id: `link-${link.target}`, severity: "warning", title: "Broken wikilink", detail: `⟦${link.target}⟧`, action: { label: "create", ai: false, run: { kind: "createPage", target: link.target } } });
  }
  for (const diagnostic of input.rendered?.diagnostics ?? []) {
    add({ id: `render-${diagnostic.line}-${diagnostic.message}`, severity: "warning", title: diagnostic.message, detail: `Markdown line ${diagnostic.line}`, action: { label: "show", ai: false, run: { kind: "showLine", line: diagnostic.line } } });
  }

  const rank: Record<CheckSeverity, number> = { error: 0, warning: 1, note: 2 };
  return checks.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** Problems that block a confident publish: errors and warnings, not notes. */
export function toFix(checks: Check[]): number {
  return checks.filter((check) => check.severity !== "note").length;
}

export function documentStats(doc: Node, rendered: Rendered | null): DocumentStats {
  let words = 0;
  let links = 0;
  doc.descendants((node) => {
    if (node.type.name === "codeBlock") return false;
    if (node.isText) {
      words += (node.text ?? "").split(/\s+/).filter(Boolean).length;
      if (node.marks.some((mark) => mark.type.name === "link")) links += 1;
    }
    return true;
  });
  const wikilinks = rendered?.links ?? [];
  return {
    words,
    readingMinutes: rendered?.reading_min ?? Math.max(1, Math.round(words / 230)),
    links: links + wikilinks.length,
    brokenLinks: wikilinks.filter((link) => !link.resolved).length,
  };
}

/** The publish dialog's checklist: each requirement, met or not. */
export function publishChecklist(checks: Check[], stats: DocumentStats): { ok: boolean; text: string }[] {
  const has = (prefix: string) => checks.some((check) => check.id.startsWith(prefix));
  const broken = checks.filter((check) => check.id.startsWith("link-")).map((check) => check.detail);
  return [
    { ok: !has("alt-"), text: has("alt-") ? "An image has no alt text" : "Every image has alt text" },
    {
      ok: stats.brokenLinks === 0,
      text: stats.brokenLinks === 0 ? `${stats.links} links, all reachable` : `Wikilink ${broken.join(", ")} has no page · a stub will be created`,
    },
    {
      ok: !has("summary") && !has("topic") && !has("slug") && !has("title"),
      text: !has("summary") && !has("topic") && !has("slug") && !has("title") ? "Summary, topic and slug set" : "Summary, topic or slug missing",
    },
  ];
}
