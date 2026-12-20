/**
 * The editor workspace's layout: which view the document is in and which panels are open.
 *
 * One reducer owns it so every way of changing the layout (the strip's toggles, the activity
 * bar, keyboard shortcuts, the ⌘K palette) agrees on the rules: picking the open panel's
 * activity again closes it, picking another switches to it, and zen is simply both panels
 * closed, so leaving zen restores both.
 */

export type EditorView = "visual" | "markdown";
export type LeftPanel = "files" | "outline" | "find" | "history";
export type RightTab = "block" | "document" | "checks" | "ai" | "tools";

export type Layout = {
  view: EditorView;
  leftOpen: boolean;
  left: LeftPanel;
  rightOpen: boolean;
  right: RightTab;
};

export type LayoutAction =
  | { type: "setView"; view: EditorView }
  | { type: "toggleView" }
  | { type: "toggleLeft" }
  | { type: "toggleRight" }
  | { type: "toggleZen" }
  | { type: "closePanels" }
  | { type: "activity"; panel: LeftPanel }
  | { type: "openLeft"; panel: LeftPanel }
  | { type: "openRight"; tab: RightTab }
  | { type: "restore"; layout: Layout };

export const DEFAULT_LAYOUT: Layout = {
  view: "visual",
  leftOpen: true,
  left: "files",
  rightOpen: true,
  right: "document",
};

export function isZen(layout: Layout): boolean {
  return !layout.leftOpen && !layout.rightOpen;
}

export function layoutReducer(layout: Layout, action: LayoutAction): Layout {
  switch (action.type) {
    case "setView":
      return { ...layout, view: action.view };
    case "toggleView":
      return { ...layout, view: layout.view === "visual" ? "markdown" : "visual" };
    case "toggleLeft":
      return { ...layout, leftOpen: !layout.leftOpen };
    case "toggleRight":
      return { ...layout, rightOpen: !layout.rightOpen };
    case "toggleZen": {
      const open = isZen(layout);
      return { ...layout, leftOpen: open, rightOpen: open };
    }
    case "closePanels":
      return { ...layout, leftOpen: false, rightOpen: false };
    case "activity":
      return layout.leftOpen && layout.left === action.panel
        ? { ...layout, leftOpen: false }
        : { ...layout, leftOpen: true, left: action.panel };
    case "openLeft":
      return { ...layout, leftOpen: true, left: action.panel };
    case "openRight":
      return { ...layout, rightOpen: true, right: action.tab };
    case "restore":
      return action.layout;
  }
}

const LEFT_PANELS: readonly LeftPanel[] = ["files", "outline", "find", "history"];
/** The right panel's tabs in the order of their keys, ⌘⌥1 to ⌘⌥5. */
export const RIGHT_TABS: readonly RightTab[] = ["block", "document", "checks", "ai", "tools"];

/** Reads a stored layout back, field by field, so a stale or hand-edited value can't break
 *  the editor: anything unrecognised falls back to the default for that field. */
export function parseLayout(raw: string | null): Layout {
  if (!raw) return DEFAULT_LAYOUT;
  let stored: Partial<Record<keyof Layout, unknown>>;
  try {
    stored = JSON.parse(raw) as typeof stored;
  } catch {
    return DEFAULT_LAYOUT;
  }
  if (!stored || typeof stored !== "object") return DEFAULT_LAYOUT;
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    view: pick(stored.view, ["visual", "markdown"] as const, DEFAULT_LAYOUT.view),
    leftOpen: typeof stored.leftOpen === "boolean" ? stored.leftOpen : DEFAULT_LAYOUT.leftOpen,
    left: pick(stored.left, LEFT_PANELS, DEFAULT_LAYOUT.left),
    rightOpen: typeof stored.rightOpen === "boolean" ? stored.rightOpen : DEFAULT_LAYOUT.rightOpen,
    right: pick(stored.right, RIGHT_TABS, DEFAULT_LAYOUT.right),
  };
}

export const LAYOUT_STORAGE_KEY = "editor-layout";

/** Matches the stylesheet's breakpoint (`_editor.scss`) below which the panels float over the page instead of pushing it (Refresh30, M316). */
export const NARROW_LAYOUT_QUERY = "(max-width: 1200px)";

/** The layout a session opens with: the stored one, except that on a narrow screen, where an
 *  open panel covers the canvas, both panels start closed so the document is what you see first. */
export function openingLayout(stored: Layout, narrow: boolean): Layout {
  return narrow ? { ...stored, leftOpen: false, rightOpen: false } : stored;
}

/** Matches the stylesheet's phone breakpoint for the editor (`_editor.scss`): its own top bar, a toolbar above the keyboard, and the side panel as a sheet. */
export const EDITOR_PHONE_QUERY = "(max-width: 560px)";
