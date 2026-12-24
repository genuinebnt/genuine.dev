/**
 * Site-wide single-key shortcuts (docs/redesign Shortcuts board), as a pure resolver:
 * a key plus the pending prefix in, an action and the next prefix out. `KeyboardShortcuts`
 * performs the actions.
 */

import { editHref, readableSlug } from "./navigation";

export type ShortcutAction =
  | { kind: "search" }
  | { kind: "help" }
  | { kind: "toggle-mode" }
  | { kind: "toggle-zen" }
  | { kind: "edit-page" }
  | { kind: "new-post" }
  | { kind: "go"; href: string };

/** A `G` press waiting for its second key, and until when. */
export type PendingPrefix = { key: "g"; until: number } | null;

/** How long `G` waits for the second key of a jump. */
export const PREFIX_WINDOW_MS = 1200;
/** A reader who has not pressed the second key by now is shown what it can be. */
export const JUMP_HINT_AFTER_MS = 350;
/** How long that stays, and how long `G` then waits. */
export const JUMP_HINT_MS = 3500;

/** A page `G` and `key` go to. */
export type Jump = { key: string; label: string; href: string };

const PUBLIC_JUMPS: Jump[] = [
  { key: "h", label: "Home", href: "/" },
  { key: "w", label: "Articles", href: "/writing" },
  { key: "s", label: "Series", href: "/series" },
  { key: "k", label: "Wiki", href: "/wiki" },
  { key: "g", label: "Graph", href: "/graph" },
  { key: "d", label: "Explore", href: "/discover" },
];

const OWNER_JUMPS: Jump[] = [
  { key: "l", label: "Library", href: "/admin" },
  { key: "a", label: "Analytics", href: "/admin/analytics" },
  { key: "e", label: "Editor", href: "/admin/new" },
];

/** Where `G` can go for whoever is here. */
export const jumpsFor = (signedIn: boolean): Jump[] => (signedIn ? [...PUBLIC_JUMPS, ...OWNER_JUMPS] : PUBLIC_JUMPS);

export type ShortcutInput = {
  key: string;
  /** Any of ⌘/Ctrl/Alt held: those combinations belong to other handlers. */
  modified: boolean;
  /** Focus is in a text field or editable content, where letters are typing. */
  typing: boolean;
  signedIn: boolean;
  now: number;
};

/** Focus is in a text field or editable content, where letters are typing. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
}

export function resolveShortcut(
  input: ShortcutInput,
  pending: PendingPrefix,
): { action: ShortcutAction | null; pending: PendingPrefix } {
  if (input.modified || input.typing) return { action: null, pending: null };
  const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;

  if (pending && input.now <= pending.until) {
    const href = jumpsFor(input.signedIn).find((jump) => jump.key === key)?.href;
    return { action: href ? { kind: "go", href } : null, pending: null };
  }

  switch (key) {
    case "g":
      return { action: null, pending: { key: "g", until: input.now + PREFIX_WINDOW_MS } };
    case "/":
      return { action: { kind: "search" }, pending: null };
    case "?":
      return { action: { kind: "help" }, pending: null };
    case "t":
      return { action: { kind: "toggle-mode" }, pending: null };
    case "z":
    case "f":
      return { action: { kind: "toggle-zen" }, pending: null };
    case "e":
      return { action: input.signedIn ? { kind: "edit-page" } : null, pending: null };
    case "n":
      return { action: input.signedIn ? { kind: "new-post" } : null, pending: null };
    default:
      return { action: null, pending: null };
  }
}

export type ShortcutRow = { label: string; keys: string[] };
export type ShortcutGroup = { title: string; rows: ShortcutRow[] };

/** Keys that work on every page. */
const ANYWHERE: ShortcutGroup = {
  title: "Anywhere",
  rows: [
    { label: "Search", keys: ["⌘", "K", "or", "/"] },
    { label: "This sheet", keys: ["?"] },
    { label: "Light / dark / system", keys: ["T"] },
    { label: "Focus reading (zen)", keys: ["F", "or", "Z"] },
    { label: "Close", keys: ["esc"] },
  ],
};

const jumpGroup = (signedIn: boolean): ShortcutGroup => ({
  title: "Jump · press G, then",
  rows: jumpsFor(signedIn).map(({ label, key }) => ({ label, keys: [key.toUpperCase()] })),
});

const READING: ShortcutGroup = {
  title: "Reading a post",
  rows: [
    { label: "Next / previous section", keys: ["J", "K"] },
    { label: "Contents / side panel", keys: ["⌘", "B", "or", "⌥", "⌘", "B"] },
    { label: "Like", keys: ["L"] },
    { label: "Copy link to section", keys: ["C"] },
    { label: "Highlight the selection", keys: ["H"] },
    { label: "Step a diagram", keys: ["←", "→", "space"] },
  ],
};

const EDITING: ShortcutGroup = {
  title: "In the editor",
  rows: [
    { label: "Save now", keys: ["⌘", "S"] },
    { label: "Toggle preview", keys: ["⌘", "P"] },
    { label: "Publish", keys: ["⌘", "⇧", "P"] },
  ],
};

const GRAPH: ShortcutGroup = {
  title: "On the graph",
  rows: [
    { label: "Move to the nearest page", keys: ["←", "↑", "↓", "→"] },
    { label: "Find a page", keys: ["/"] },
  ],
};

const CALENDAR: ShortcutGroup = {
  title: "On the Calendar",
  rows: [
    { label: "Move between days", keys: ["←", "↑", "↓", "→"] },
    { label: "Month before / after", keys: ["PgUp", "PgDn"] },
    { label: "Today", keys: ["."] },
    { label: "Month, Week, Year, List", keys: ["M", "W", "Y", "L"] },
    { label: "New idea on this day", keys: ["I"] },
  ],
};

const ARTICLES: ShortcutGroup = {
  title: "On Articles",
  rows: [{ label: "List, Grid, Timeline", keys: ["1", "2", "3"] }],
};

/** Keys that work for the owner, so the sheet offers `E` only where there is something to edit. */
function signedInGroup(pathname: string): ShortcutGroup {
  const rows: ShortcutRow[] = [];
  if (editHref(pathname)) rows.push({ label: "Edit this page", keys: ["E"] });
  rows.push({ label: "New post", keys: ["N"] });
  if (pathname.startsWith("/admin")) rows.push({ label: "Capture an idea", keys: ["⌘", "⇧", "N", "or", "⌥", "⇧", "N"] });
  return { title: "Signed in", rows };
}

/**
 * The sheet's groups for the page the reader is on: that page's own keys first, then the
 * ones that work everywhere. Only shortcuts that work are listed.
 */
export function shortcutGroupsFor(pathname: string, signedIn: boolean): ShortcutGroup[] {
  const own: ShortcutGroup[] = [];
  if (readableSlug(pathname)) own.push(READING);
  if (pathname.startsWith("/admin/edit") || pathname === "/admin/new") own.push(EDITING);
  if (pathname === "/writing") own.push(ARTICLES);
  if (pathname === "/graph") own.push(GRAPH);
  if (pathname === "/admin/calendar" && signedIn) own.push(CALENDAR);
  return [...own, ANYWHERE, jumpGroup(signedIn), ...(signedIn ? [signedInGroup(pathname)] : [])];
}

/** How a shortcut is written in a tooltip, by the id of the thing it does. */
export const SHORTCUT_HINTS = {
  search: "⌘K",
  help: "?",
  theme: "T",
  appearance: "⌘⇧L",
  zen: "Z",
  edit: "E",
  newPost: "N",
  save: "⌘S",
  preview: "⌘P",
  publish: "⌘⇧P",
  contents: "⌘\\",
  like: "L",
} as const;
export type ShortcutHint = keyof typeof SHORTCUT_HINTS;

/** A tooltip's text: the label, then its shortcut when it has one. */
export function tipText(label: string, hint?: ShortcutHint): string {
  return hint ? `${label} · ${SHORTCUT_HINTS[hint]}` : label;
}
