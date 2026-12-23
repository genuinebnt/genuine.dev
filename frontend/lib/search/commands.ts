/**
 * What the ⌘K palette can do besides find pages. Shortcut actions go through the
 * same runner as their keys (`useRunAction`), so the two can't drift apart.
 * Which commands exist depends on where the reader is and whether they are signed in.
 */

import { SETTINGS_SECTIONS, type SettingsSection } from "../admin/settingsSections";
import type { RailFacts } from "../admin/settingsFacts";
import type { AgentAction } from "../agent/actions";
import { dockAvailable, openAssistant } from "../agent/dock";
import { setTrayOpen } from "../agent/jobsStore";
import { INSERT_ITEMS } from "../editor/blocks";
import { COLLECTION_ORDER, COLLECTIONS } from "../library";
import { runAction } from "../actions/registry";
import { toggleTimer, resetTimer } from "../focusTimer";
import { areaLabel, defaultNavigation, editHref, OPEN_COMPANION_EVENT, OPEN_CONTENTS_EVENT, OPEN_READING_SETTINGS_EVENT, readableSlug, seriesNeighbours, type NavSummary, type NavigationSettings, type PublicArea } from "../navigation";
import { postPath } from "../cmsPages";
import { toggleSaved } from "../savedPosts";
import type { ShortcutAction } from "../shortcuts";
import { featureIsOn } from "../siteFeatures";
import { FONT_FAMILIES, FONT_SCALES, readReadingPrefs, writeReadingPrefs } from "../siteExtras";
import { pickableFamilies, setReaderFamily } from "../theme";
import { word } from "../words";
import type { Command } from "./palette";

export type CommandContext = {
  signedIn: boolean;
  pathname: string;
  /** Topics the published documents belong to, offered as places to go once searched for. */
  topics: string[];
  run: (action: ShortcutAction) => void;
  navigate: (href: string) => void;
  /** The owner's areas and header widgets: which pages are on, what they are called, whether the timer is shown. */
  navigation?: NavigationSettings;
  /** The series order, for next and previous part. */
  summary?: NavSummary | null;
  /** What each settings section holds right now, once asked: shown under it and searchable ("comments off"). */
  settingsFacts?: RailFacts | null;
  /** Slugs of the posts this reader saved. */
  saved?: ReadonlySet<string>;
  /** What the assistant can be asked to do here, when it is switched on for the owner. `ask` answers in the palette, `open` hands a long run to the panel. */
  agent?: { actions: AgentAction[]; ask: (action: AgentAction) => void; open: (action: AgentAction) => void } | null;
  /** Asks in the palette for a post and the time to publish it at. */
  schedule?: () => void;
};

/** Words a settings section is also called, beyond its title and description. */
const SETTINGS_ALIASES: Partial<Record<SettingsSection, string[]>> = {
  site: ["title", "domain", "about", "profile", "seo"],
  appearance: ["theme", "colour", "color", "dark", "layout"],
  navigation: ["menu", "tabs", "widgets"],
  topics: ["tags", "colours", "covers"],
  comments: ["discussions", "moderation", "analytics"],
  ai: ["ask", "model", "assistant", "agent"],
  newsletter: ["subscribers", "email", "sent", "csv"],
  account: ["password", "passphrase", "sign out", "logout"],
  backup: ["export", "download", "github", "restore"],
  deploy: ["release", "rollback", "ship"],
  device: ["density", "compact", "this browser"],
  features: ["guestbook", "glossary", "words", "rename", "til"],
  workflows: ["schedule", "automation", "routines"],
  packs: ["tools", "mcp", "agents"],
};

/** Shown before anything is typed: the six tabs the header's Settings area has. The rest appear once searched for. */
const SETTINGS_IN_OPENING_LIST = new Set<SettingsSection>(["site", "appearance", "navigation", "topics", "ai", "newsletter"]);

const AUTHOR_PAGES: [label: string, href: string, keywords: string[], keys?: string][] = [
  ["Library", "/admin", ["posts", "drafts", "all documents"], "G L"],
  ["Analytics", "/admin/analytics", ["views", "traffic", "stats"], "G A"],
  ["Server analytics", "/admin/analytics/server", ["errors", "uptime", "load", "cpu", "memory", "disk", "vps", "requests", "database backups", "jobs"]],
  ["Calendar", "/admin/calendar", ["schedule", "publishing"]],
  ["Images", "/admin/images", ["media library", "pictures", "uploads", "unused", "photos"]],
  ["Trash", "/admin/trash", ["deleted", "restore", "undo", "bin", "recycle", "library"]],
  ["Assistant", "/admin/assistant", ["ai", "chat", "agent", "ask"]],
  ["Author tools", "/admin/tools", ["import", "review links", "social card", "goals", "find and replace"]],
  ["Extend", "/admin/extend", ["ladder", "change brief", "pull request", "workflow", "skill", "tool"]],
  ["Screens", "/admin/screens", ["review", "screenshots", "layout", "findings", "overflow"]],
  ["Site health", "/admin/health", ["broken links", "alt text", "old posts", "checks"]],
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

/** Save or unsave the post being read, and step through its series. */
function postCommands(slug: string, saved: ReadonlySet<string>, summary: NavSummary | null, navigate: (href: string) => void): Command[] {
  const commands: Command[] = [
    {
      id: "toggle-saved",
      section: "page",
      label: saved.has(slug) ? "Remove from saved" : "Save this post",
      keywords: ["bookmark", "read later", "favourite"],
      run: () => toggleSaved(slug),
    },
  ];
  const neighbours = summary ? seriesNeighbours(summary, slug) : null;
  if (neighbours?.next) commands.push({ id: "series-next", section: "page", label: "Next part", sub: neighbours.name, keywords: ["series", "continue", "following"], run: () => navigate(postPath(neighbours.next as string)) });
  if (neighbours?.previous) commands.push({ id: "series-previous", section: "page", label: "Previous part", sub: neighbours.name, keywords: ["series", "back", "earlier"], run: () => navigate(postPath(neighbours.previous as string)) });
  return commands;
}

/** The header's focus timer, offered only while the owner shows it. */
function timerCommands(navigation: NavigationSettings): Command[] {
  if (!navigation.widgets.pomodoro) return [];
  return [
    { id: "timer-toggle", section: "read", label: "Start or pause the timer", sub: "the header's focus timer", keywords: ["pomodoro", "focus", "stopwatch", "countdown"], run: toggleTimer },
    { id: "timer-reset", section: "read", label: "Reset the timer", keywords: ["pomodoro", "focus", "stopwatch", "countdown", "clear"], typedOnly: true, run: resetTimer },
  ];
}

export function paletteCommands({ signedIn, pathname, topics, run, navigate, agent, navigation = defaultNavigation(), summary = null, saved = new Set(), settingsFacts = null, schedule }: CommandContext): Command[] {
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
        sub: action.tray ? "runs in the tray" : action.hint,
        keywords: ["assistant", "ai", "agent", "ask"],
        stays: !action.tray,
        run: () => (action.tray ? agent.open(action) : agent.ask(action)),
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
      { id: "companion", section: "page", label: "Open the reading companion", sub: "ask about this page", keywords: ["ai", "assistant", "explain", "summarise", "ask"], run: () => window.dispatchEvent(new Event(OPEN_COMPANION_EVENT)) },
    );
    if (pathname.startsWith("/writing/")) commands.push(...postCommands(readableSlug(pathname) ?? "", saved, summary, navigate));
  } else if (!editing) {
    commands.push({ id: "copy-link", section: "page", label: "Copy link to this page", keywords: ["share", "url"], run: () => copy(window.location.href) });
  }
  if (signedIn && editTarget) {
    commands.push({ id: "edit", section: "page", label: pathname.startsWith("/topics/") ? "Edit topics" : "Open in editor", keywords: ["edit", "write"], keys: "E", run: () => run({ kind: "edit-page" }) });
  }
  if (signedIn && editing) {
    commands.push(
      { id: "editor-save", section: "page", label: "Save now", keys: "⌘S", run: () => runAction("editor.save") },
      { id: "editor-preview", section: "page", label: "Toggle preview", keys: "⌘P", run: () => runAction("editor.setPreview") },
      { id: "editor-typewriter", section: "page", label: "Toggle typewriter mode", keywords: ["focus", "center", "dim", "writing"], run: () => runAction("editor.setTypewriter") },
      { id: "editor-publish", section: "page", label: "Publish", sub: "make it public now", keys: "⌘⇧P", keywords: ["release", "ship", "go live"], run: () => runAction("editor.publish", { mode: "now" }) },
      { id: "editor-schedule", section: "page", label: "Schedule publishing", sub: "pick a date and time", keywords: ["later", "queue"], run: () => runAction("editor.publish", { mode: "schedule" }) },
      { id: "editor-unpublish", section: "page", label: "Unpublish", sub: "move it back to drafts", keywords: ["draft", "hide", "take down"], run: () => runAction("editor.unpublish") },
    );
  }

  if (signedIn && editing) {
    // Templates are many; they appear once searched for ("insert callout").
    for (const item of INSERT_ITEMS) {
      if (item.insert.kind !== "markdown") continue;
      commands.push({ id: `insert-${item.id}`, section: "page", label: `Insert ${item.label}`, sub: item.hint, keywords: ["block", "template", "add", item.keywords], typedOnly: true, run: () => runAction("editor.insertItem", { item: item.id }) });
    }
  }

  const areaOn = (area: PublicArea) => navigation.areas.find((setting) => setting.area === area)?.enabled ?? true;
  commands.push(go("go-home", "Home", "/", "G H"));
  // An area the owner switched off in Settings → Navigation has no tab, so the palette does not send readers there either.
  if (areaOn("writing")) commands.push(go("go-writing", areaLabel("writing", navigation), "/writing", "G W", ["posts", "blog", "articles"]));
  if (areaOn("series")) commands.push(go("go-series", areaLabel("series", navigation), "/series", "G S", ["collections", "courses"]));
  if (areaOn("wiki")) commands.push(go("go-wiki", areaLabel("wiki", navigation), "/wiki", "G K", ["notes", "reference", "books"]));
  if (areaOn("explore")) {
    commands.push(
      go("go-graph", "Graph", "/graph", "G G", ["links", "map", "network"]),
      go("go-discover", "Explore", "/discover", "G D", ["discover", "explore", "find new", "similar"]),
    );
  }
  commands.push(
    go("go-topics", "Topics", "/topics", undefined, ["tags", "subjects"]),
    { id: "go-saved", section: "go", label: "Go to saved posts", keywords: ["bookmarks", "read later", "favourites"], run: () => run({ kind: "go", href: "/writing?state=saved" }) },
    go("go-changelog", "Changelog", "/changelog", undefined, ["what's new", "updates", "releases"]),
    go("go-feeds", "Feeds", "/feeds", undefined, ["rss", "atom", "subscribe"]),
    go("go-status", "Status", "/status", undefined, ["uptime", "health", "down"]),
  );
  if (featureIsOn("til")) commands.push(go("go-til", word("til"), "/til", undefined, ["short notes", "today i learned", "notes"]));
  if (featureIsOn("glossary")) commands.push(go("go-glossary", "Glossary", "/glossary", undefined, ["terms", "definitions"]));
  if (featureIsOn("guestbook")) commands.push(go("go-guestbook", word("guestbook"), "/guestbook", undefined, ["notes", "say hello", "sign"]));
  if (featureIsOn("newsletter")) commands.push(go("go-newsletter", "Newsletter archive", "/newsletter", undefined, ["issues", "emails", "past"]));

  if (signedIn) {
    commands.push({ id: "new-post", section: "author", label: "New post", sub: "start writing", keys: "N", keywords: ["write", "create", "draft", "compose"], run: () => run({ kind: "new-post" }) });
    if (schedule) commands.push({ id: "schedule-post", section: "change", label: "Schedule a post", sub: "pick a draft and a time", keywords: ["publish later", "queue", "reschedule", "calendar"], typedOnly: true, stays: true, run: schedule });
    for (const [label, href, keywords, keys] of AUTHOR_PAGES) {
      commands.push({ ...go(`go-${href}`, label, href, keys, keywords), section: "author", label });
    }
    // The Library tabs the header shows, minus "Everything" (the Library itself). Rare enough to wait for a search.
    for (const id of COLLECTION_ORDER) {
      const collection = COLLECTIONS[id];
      if (id === "everything" || (id === "til" && !featureIsOn("til"))) continue;
      commands.push({ ...go(`library-${id}`, collection.label, collection.href, undefined, [collection.why, "library"]), section: "author", label: `Library · ${collection.label}`, typedOnly: true });
    }
    if (featureIsOn("guestbook")) commands.push({ ...go("go-/admin/guestbook", word("guestbook"), "/admin/guestbook", undefined, ["notes", "moderation", "hello"]), section: "author", label: `${word("guestbook")} notes` });
    if (featureIsOn("glossary")) commands.push({ ...go("go-/admin/glossary", "Glossary", "/admin/glossary", undefined, ["terms", "definitions", "edit"]), section: "author", label: "Edit glossary" });
    if (agent) {
      commands.push(
        ...(dockAvailable(pathname)
          ? [{ id: "assistant-open", section: "author" as const, label: "Open the assistant", sub: "beside this page", keywords: ["ai", "chat", "agent", "panel", "ask"], run: () => openAssistant() }]
          : []),
        { id: "assistant-jobs", section: "author", label: "Show background jobs", sub: "the assistant's tray", keywords: ["runs", "tray", "tasks", "agent", "running"], run: () => setTrayOpen(true) },
        { ...go("go-/admin/assistant/inbox", "Assistant inbox", "/admin/assistant/inbox", undefined, ["waiting", "approve", "proposals", "review"]), section: "author", label: "Assistant inbox" },
        { ...go("go-/admin/assistant/changes", "Assistant changes", "/admin/assistant/changes", undefined, ["undo", "history", "journal", "what changed", "take back"]), section: "author", label: "What the assistant changed" },
        { ...go("go-/admin/assistant/memory", "Assistant memory", "/admin/assistant/memory", undefined, ["remembers", "notes", "context"]), section: "author", label: "Assistant memory" },
      );
    }
    for (const section of SETTINGS_SECTIONS) {
      const status = settingsFacts?.meta[section.id];
      commands.push({
        ...go(`settings-${section.id}`, section.title, `/admin/settings/${section.id}`, undefined, ["preferences", section.id.replace("-", " "), section.why, ...(SETTINGS_ALIASES[section.id] ?? []), ...(settingsFacts?.values[section.id] ?? []), ...(status ? [status] : [])]),
        section: "settings",
        label: `Settings · ${section.title}`,
        sub: status || undefined,
        typedOnly: !SETTINGS_IN_OPENING_LIST.has(section.id),
      });
    }
  } else {
    commands.push({ id: "sign-in", section: "site", label: "Sign in", sub: "the writing desk", keywords: ["login", "admin", "author"], run: () => navigate("/admin/login") });
  }

  commands.push(
    { id: "theme", section: "read", label: "Toggle theme", sub: "light · dark", keys: "T", keywords: ["dark", "light", "mode", "night"], run: () => run({ kind: "toggle-mode" }) },
    { id: "zen", section: "read", label: "Zen mode", sub: "hide everything but the words", keys: "Z", keywords: ["focus", "distraction free", "reader"], run: () => run({ kind: "toggle-zen" }) },
    { id: "font-larger", section: "read", label: "Larger text", keywords: ["font size", "bigger", "zoom in"], run: () => stepFontScale(1) },
    { id: "font-smaller", section: "read", label: "Smaller text", keywords: ["font size", "zoom out"], run: () => stepFontScale(-1) },
    ...timerCommands(navigation),
    { id: "subscribe", section: "site", label: "Subscribe to the newsletter", sub: "new posts by email", keywords: ["email", "follow", "updates"], run: () => subscribe(navigate) },
    { id: "rss", section: "site", label: "Open the RSS feed", keywords: ["atom", "feed", "follow", "reader"], run: () => window.open("/feed.xml", "_blank", "noopener") },
    { id: "shortcuts", section: "site", label: "Keyboard shortcuts", keys: "?", keywords: ["keys", "help", "hotkeys"], run: () => run({ kind: "help" }) },
  );

  // Long lists would crowd the opening view; they appear once a search finds them.
  for (const family of FONT_FAMILIES) {
    commands.push({ id: `font-${family}`, section: "read", label: `Font: ${family}`, keywords: ["typeface", "reading font"], typedOnly: true, run: () => writeReadingPrefs({ fontFamily: family }) });
  }
  for (const family of pickableFamilies()) {
    commands.push({ id: `family-${family.key}`, section: "read", label: `Theme: ${family.name}`, keywords: [family.mood, "colours", "palette"], typedOnly: true, run: () => setReaderFamily(family.key) });
  }
  for (const series of summary?.series ?? []) {
    commands.push({ ...go(`series-${series.slug}`, `series ${series.name}`, `/series/${series.slug}`, undefined, ["course", "parts"]), typedOnly: true });
  }
  for (const topic of topics) {
    commands.push({ ...go(`topic-${topic}`, `topic ${topic}`, `/topics/${encodeURIComponent(topic)}`), typedOnly: true });
  }
  return commands;
}
