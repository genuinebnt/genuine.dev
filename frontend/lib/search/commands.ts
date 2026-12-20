/**
 * What the ⌘K palette can do besides find pages. Shortcut actions go through the
 * same runner as their keys (`useRunAction`), so the two can't drift apart.
 * Which commands exist depends on where the reader is and whether they are signed in.
 */

import type { AgentAction } from "../agent/actions";
import { INSERT_ITEMS } from "../editor/blocks";
import { insertIntoEditor, sendEditorCommand } from "../editor/commands";
import { editHref, OPEN_CONTENTS_EVENT, OPEN_READING_SETTINGS_EVENT, readableSlug } from "../navigation";
import type { ShortcutAction } from "../shortcuts";
import { FONT_FAMILIES, FONT_SCALES, readReadingPrefs, writeReadingPrefs } from "../siteExtras";
import { setSessionFamily, THEME_FAMILIES } from "../theme";
import type { Command } from "./palette";

export type CommandContext = {
  signedIn: boolean;
  pathname: string;
  /** Topics the published documents belong to, offered as places to go once searched for. */
  topics: string[];
  run: (action: ShortcutAction) => void;
  navigate: (href: string) => void;
  /** What the assistant can be asked to do here, when it is switched on for the owner; `open` hands it to the assistant panel. */
  agent?: { actions: AgentAction[]; open: (action: AgentAction) => void } | null;
};

const SETTINGS_SECTIONS: [label: string, href: string, keywords: string[]][] = [
  ["Site", "/admin/settings/site", ["title", "domain", "about"]],
  ["Appearance", "/admin/settings/appearance", ["theme", "fonts", "layout", "colour", "color"]],
  ["Navigation", "/admin/settings/navigation", ["header", "menu", "tabs", "widgets"]],
  ["Topics", "/admin/settings/topics", ["tags", "colours", "covers"]],
  ["Comments", "/admin/settings/comments", ["discussions", "moderation"]],
  ["AI", "/admin/settings/ai", ["ask", "model", "embeddings"]],
  ["Newsletter", "/admin/settings/newsletter", ["subscribers", "email"]],
];

const AUTHOR_PAGES: [label: string, href: string, keywords: string[], keys?: string][] = [
  ["Library", "/admin", ["posts", "drafts", "all documents"], "G L"],
  ["Analytics", "/admin/analytics", ["views", "traffic", "stats"], "G A"],
  ["Calendar", "/admin/calendar", ["schedule", "publishing"]],
  ["Assistant", "/admin/assistant", ["ai", "chat", "agent", "ask"]],
  ["Author tools", "/admin/tools", ["import", "export", "maintenance"]],
  ["Glossary", "/admin/glossary", ["terms", "definitions"]],
  ["Guestbook", "/admin/guestbook", ["notes", "moderation", "hello"]],
];

export function isEditor(pathname: string): boolean {
  return pathname.startsWith("/admin/edit") || pathname === "/admin/new";
}

/** Brings the footer's newsletter form into view, from wherever the reader is. */
function subscribe(navigate: (href: string) => void) {
  const form = document.getElementById("subscribe");
  if (!form) {
    navigate("/#subscribe");
    return;
  }
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  form.querySelector("input")?.focus({ preventScroll: true });
}

/** One step up or down the font sizes, stopping at either end. */
function stepFontScale(by: 1 | -1) {
  const at = FONT_SCALES.indexOf(readReadingPrefs().fontScale);
  const next = FONT_SCALES[Math.max(0, Math.min(FONT_SCALES.length - 1, at + by))];
  writeReadingPrefs({ fontScale: next });
}

function copy(text: string) {
  void navigator.clipboard.writeText(text);
}

export function paletteCommands({ signedIn, pathname, topics, run, navigate, agent }: CommandContext): Command[] {
  const go = (id: string, label: string, href: string, keys?: string, keywords?: string[]): Command => ({
    id,
    section: "go",
    label: `Go to ${label}`,
    keywords,
    keys,
    run: () => run({ kind: "go", href }),
  });

  const commands: Command[] = [];
  const reading = readableSlug(pathname) !== null;
  const editing = isEditor(pathname);
  const editTarget = editHref(pathname);

  // The assistant's own actions for this page come before everything else (board 16): the owner asked for the agent, not a page.
  if (signedIn && agent) {
    const sectionLabel = readableSlug(pathname) !== null || isEditor(pathname) ? "On this post" : "On this page";
    for (const action of agent.actions) {
      commands.push({
        id: `agent-${action.id}`,
        section: "agent",
        sectionLabel,
        label: action.label,
        sub: action.tray ? "runs in the tray" : undefined,
        keywords: ["assistant", "ai", "agent", "ask"],
        run: () => agent.open(action),
      });
    }
  }

  // Commands about the page the reader is on come first.
  if (reading) {
    commands.push(
      { id: "copy-link", section: "page", label: "Copy link to this page", keywords: ["share", "url"], run: () => copy(window.location.href) },
      {
        id: "copy-markdown-link",
        section: "page",
        label: "Copy as a Markdown link",
        keywords: ["share", "reference"],
        run: () => copy(`[${document.title}](${window.location.href})`),
      },
      { id: "contents", section: "page", label: "Show contents", sub: "headings of this page", keywords: ["outline", "toc", "sections"], run: () => window.dispatchEvent(new Event(OPEN_CONTENTS_EVENT)) },
      { id: "reading-settings", section: "page", label: "Reading settings", sub: "size · width · spacing", keywords: ["typography", "font", "width"], run: () => window.dispatchEvent(new Event(OPEN_READING_SETTINGS_EVENT)) },
    );
  } else if (!editing) {
    commands.push({ id: "copy-link", section: "page", label: "Copy link to this page", keywords: ["share", "url"], run: () => copy(window.location.href) });
  }
  if (signedIn && editTarget) {
    commands.push({ id: "edit", section: "page", label: pathname.startsWith("/topics/") ? "Edit topics" : "Open in editor", keywords: ["edit", "write"], keys: "E", run: () => run({ kind: "edit-page" }) });
  }
  if (signedIn && editing) {
    commands.push(
      { id: "editor-save", section: "page", label: "Save now", keys: "⌘S", run: () => sendEditorCommand("save") },
      { id: "editor-preview", section: "page", label: "Toggle preview", keys: "⌘P", run: () => sendEditorCommand("preview") },
      { id: "editor-typewriter", section: "page", label: "Toggle typewriter mode", keywords: ["focus", "center", "dim", "writing"], run: () => sendEditorCommand("typewriter") },
      { id: "editor-publish", section: "page", label: "Publish", sub: "make it public now", keys: "⌘⇧P", keywords: ["release", "ship", "go live"], run: () => sendEditorCommand("publish") },
      { id: "editor-schedule", section: "page", label: "Schedule publishing", sub: "pick a date and time", keywords: ["later", "queue"], run: () => sendEditorCommand("schedule") },
      { id: "editor-unpublish", section: "page", label: "Unpublish", sub: "move it back to drafts", keywords: ["draft", "hide", "take down"], run: () => sendEditorCommand("unpublish") },
    );
  }

  if (signedIn && editing) {
    // Templates are many; they appear once searched for ("insert callout").
    for (const item of INSERT_ITEMS) {
      if (item.insert.kind !== "markdown") continue;
      const source = item.insert.source;
      commands.push({ id: `insert-${item.id}`, section: "page", label: `Insert ${item.label}`, sub: item.hint, keywords: ["block", "template", "add", item.keywords], typedOnly: true, run: () => insertIntoEditor(source) });
    }
  }

  commands.push(
    go("go-home", "Home", "/", "G H"),
    go("go-writing", "Articles", "/writing", "G W", ["posts", "blog", "articles"]),
    go("go-series", "Series", "/series", "G S", ["collections", "courses"]),
    go("go-wiki", "Wiki", "/wiki", "G K", ["notes", "reference", "books"]),
    go("go-graph", "Graph", "/graph", "G G", ["links", "map", "network"]),
    go("go-discover", "Explore", "/discover", "G D", ["discover", "explore", "find new", "similar"]),
    go("go-topics", "Topics", "/topics", undefined, ["tags", "subjects"]),
  );

  if (signedIn) {
    commands.push({ id: "new-post", section: "author", label: "New post", sub: "start writing", keys: "N", keywords: ["write", "create", "draft", "compose"], run: () => run({ kind: "new-post" }) });
    for (const [label, href, keywords, keys] of AUTHOR_PAGES) {
      commands.push({ ...go(`go-${href}`, label, href, keys, keywords), section: "author", label });
    }
    for (const [label, href, keywords] of SETTINGS_SECTIONS) {
      commands.push({ ...go(`settings-${href}`, label, href, undefined, ["preferences", ...keywords]), section: "settings", label: `Settings · ${label}` });
    }
  } else {
    commands.push({ id: "sign-in", section: "site", label: "Sign in", sub: "the writing desk", keywords: ["login", "admin", "author"], run: () => navigate("/admin/login") });
  }

  commands.push(
    { id: "theme", section: "read", label: "Toggle theme", sub: "light · dark", keys: "T", keywords: ["dark", "light", "mode", "night"], run: () => run({ kind: "toggle-mode" }) },
    { id: "zen", section: "read", label: "Zen mode", sub: "hide everything but the words", keys: "Z", keywords: ["focus", "distraction free", "reader"], run: () => run({ kind: "toggle-zen" }) },
    { id: "font-larger", section: "read", label: "Larger text", keywords: ["font size", "bigger", "zoom in"], run: () => stepFontScale(1) },
    { id: "font-smaller", section: "read", label: "Smaller text", keywords: ["font size", "zoom out"], run: () => stepFontScale(-1) },
    { id: "subscribe", section: "site", label: "Subscribe to the newsletter", sub: "new posts by email", keywords: ["email", "follow", "updates"], run: () => subscribe(navigate) },
    { id: "rss", section: "site", label: "Open the RSS feed", keywords: ["atom", "feed", "follow", "reader"], run: () => window.open("/feed.xml", "_blank", "noopener") },
    { id: "shortcuts", section: "site", label: "Keyboard shortcuts", keys: "?", keywords: ["keys", "help", "hotkeys"], run: () => run({ kind: "help" }) },
  );

  // Long lists would crowd the opening view; they appear once a search finds them.
  for (const family of FONT_FAMILIES) {
    commands.push({ id: `font-${family}`, section: "read", label: `Font: ${family}`, keywords: ["typeface", "reading font"], typedOnly: true, run: () => writeReadingPrefs({ fontFamily: family }) });
  }
  for (const family of THEME_FAMILIES) {
    commands.push({ id: `family-${family.key}`, section: "read", label: `Theme: ${family.name}`, keywords: [family.mood, "colours", "palette"], typedOnly: true, run: () => setSessionFamily(family.key) });
  }
  for (const topic of topics) {
    commands.push({ ...go(`topic-${topic}`, `topic ${topic}`, `/topics/${encodeURIComponent(topic)}`), typedOnly: true });
  }
  return commands;
}
