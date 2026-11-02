/**
 * Site-wide single-key shortcuts (docs/redesign Shortcuts board), as a pure resolver:
 * a key plus the pending prefix in, an action and the next prefix out. `KeyboardShortcuts`
 * performs the actions.
 */

export type ShortcutAction =
  | { kind: "search" }
  | { kind: "help" }
  | { kind: "toggle-mode" }
  | { kind: "toggle-zen" }
  | { kind: "edit-page" }
  | { kind: "new-post" }
  | { kind: "go"; href: string };

/** A `G` press waiting for its second key, and when it was pressed. */
export type PendingPrefix = { key: "g"; at: number } | null;

/** How long `G` waits for the second key of a jump. */
export const PREFIX_WINDOW_MS = 1200;

const PUBLIC_JUMPS: Record<string, string> = {
  h: "/",
  w: "/writing",
  s: "/series",
  k: "/wiki",
  g: "/graph",
  d: "/discover",
};

const OWNER_JUMPS: Record<string, string> = {
  l: "/admin",
  a: "/admin/analytics",
  e: "/admin/new",
};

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

  if (pending && input.now - pending.at <= PREFIX_WINDOW_MS) {
    const href = PUBLIC_JUMPS[key] ?? (input.signedIn ? OWNER_JUMPS[key] : undefined);
    return { action: href ? { kind: "go", href } : null, pending: null };
  }

  switch (key) {
    case "g":
      return { action: null, pending: { key: "g", at: input.now } };
    case "/":
      return { action: { kind: "search" }, pending: null };
    case "?":
      return { action: { kind: "help" }, pending: null };
    case "t":
      return { action: { kind: "toggle-mode" }, pending: null };
    case "z":
      return { action: { kind: "toggle-zen" }, pending: null };
    case "e":
      return { action: input.signedIn ? { kind: "edit-page" } : null, pending: null };
    case "n":
      return { action: input.signedIn ? { kind: "new-post" } : null, pending: null };
    default:
      return { action: null, pending: null };
  }
}

/** The sheet's rows, grouped as on the board. Only shortcuts that work are listed. */
export const SHORTCUT_GROUPS: { title: string; rows: { label: string; keys: string[] }[] }[] = [
  {
    title: "Anywhere",
    rows: [
      { label: "Search", keys: ["⌘", "K", "or", "/"] },
      { label: "This sheet", keys: ["?"] },
      { label: "Light / dark", keys: ["T"] },
      { label: "Zen reading", keys: ["Z"] },
      { label: "Close", keys: ["esc"] },
    ],
  },
  {
    title: "Jump · press G, then",
    rows: [
      { label: "Home", keys: ["H"] },
      { label: "Articles", keys: ["W"] },
      { label: "Series", keys: ["S"] },
      { label: "Wiki", keys: ["K"] },
      { label: "Graph · Discover", keys: ["G", "D"] },
      { label: "Library · Analytics · Editor", keys: ["L", "A", "E"] },
    ],
  },
  {
    title: "Reading a post",
    rows: [
      { label: "Next / previous section", keys: ["J", "K"] },
      { label: "Contents / side panel", keys: ["⌘", "B", "or", "⌥", "⌘", "B"] },
      { label: "Like", keys: ["L"] },
      { label: "Copy link to section", keys: ["C"] },
      { label: "Highlight the selection", keys: ["H"] },
      { label: "Step a diagram", keys: ["←", "→", "space"] },
    ],
  },
  {
    title: "Signed in",
    rows: [
      { label: "Edit this page", keys: ["E"] },
      { label: "New post", keys: ["N"] },
    ],
  },
];
