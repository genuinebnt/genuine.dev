/**
 * The editor workspace's layout: which view the document is in and which panels are open.
 *
 * One reducer owns it so every way of changing the layout (the strip's toggles, the activity
 * bar, keyboard shortcuts, the ⌘K palette) agrees on the rules: picking the open panel's
 * activity again closes it, picking another switches to it, and zen puts every bar and panel
 * away until it ends, when the panels come back as they were.
 */

export type EditorView = "visual" | "markdown";
/** The views the author can move to the other side: Outline lives on the left, Checks and AI on the right (Refresh30, M315). */
export type MovableView = "outline" | "checks" | "ai";
export type LeftPanel = "files" | "find" | "history" | MovableView;
/** `start` is the "Start a post" panel: it has a tab only while that flow is open. */
export type RightTab = "block" | "document" | "tools" | "start" | MovableView;
export type PanelSideName = "left" | "right";

export type Layout = {
  view: EditorView;
  leftOpen: boolean;
  left: LeftPanel;
  rightOpen: boolean;
  right: RightTab;
  /** The movable views that sit on the side they don't start on. */
  moved: MovableView[];
  /** Set while only the page shows: which panels were open before, for when zen ends. */
  zen: { leftOpen: boolean; rightOpen: boolean } | null;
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
  | { type: "moveView"; view: MovableView; to: PanelSideName }
  | { type: "restore"; layout: Layout };

export const DEFAULT_LAYOUT: Layout = {
  view: "visual",
  leftOpen: true,
  left: "files",
  rightOpen: true,
  right: "document",
  moved: [],
  zen: null,
};

const MOVABLE_VIEWS: readonly MovableView[] = ["outline", "checks", "ai"];
const HOME_SIDE: Record<MovableView, PanelSideName> = { outline: "left", checks: "right", ai: "right" };
/** The views each side starts with, in the order their tabs show. A moved-in view joins at the end. */
const LEFT_HOME: readonly LeftPanel[] = ["files", "outline", "find", "history"];
const RIGHT_HOME: readonly RightTab[] = ["block", "document", "checks", "ai", "start", "tools"];

/** The side a movable view is on now. */
export function sideOf(layout: Pick<Layout, "moved">, view: MovableView): PanelSideName {
  const home = HOME_SIDE[view];
  return layout.moved.includes(view) ? (home === "left" ? "right" : "left") : home;
}

/** The left panel's views in tab order: its own, minus the ones moved out, plus the ones moved in. */
export function leftViews(layout: Pick<Layout, "moved">): LeftPanel[] {
  const own = LEFT_HOME.filter((view) => !isMovable(view) || sideOf(layout, view) === "left");
  return [...own, ...MOVABLE_VIEWS.filter((view) => HOME_SIDE[view] === "right" && sideOf(layout, view) === "left")];
}

/** The right panel's views in tab order, which is also the order of their keys, ⌘⌥1 and on. */
export function rightViews(layout: Pick<Layout, "moved">, startOpen = false): RightTab[] {
  const own = RIGHT_HOME.filter((view) => (view === "start" ? startOpen : !isMovable(view) || sideOf(layout, view) === "right"));
  return [...own, ...MOVABLE_VIEWS.filter((view) => HOME_SIDE[view] === "left" && sideOf(layout, view) === "right")];
}

export function isMovable(view: string): view is MovableView {
  return (MOVABLE_VIEWS as readonly string[]).includes(view);
}

/** The layout with zen ended. */
function awake(layout: Layout): Layout {
  return layout.zen ? { ...layout, ...layout.zen, zen: null } : layout;
}

/** Actions that show a panel, and so end zen first. */
const SHOWS_A_PANEL: ReadonlySet<LayoutAction["type"]> = new Set(["openLeft", "openRight", "moveView"]);

export function layoutReducer(current: Layout, action: LayoutAction): Layout {
  if (current.zen && (action.type === "toggleLeft" || action.type === "toggleRight")) {
    // From zen both panels look closed, so either key means "show me this one".
    return { ...awake(current), ...(action.type === "toggleLeft" ? { leftOpen: true } : { rightOpen: true }) };
  }
  const layout = SHOWS_A_PANEL.has(action.type) ? awake(current) : current;
  switch (action.type) {
    case "setView":
      return { ...layout, view: action.view };
    case "toggleView":
      return { ...layout, view: layout.view === "visual" ? "markdown" : "visual" };
    case "toggleLeft":
      return { ...layout, leftOpen: !layout.leftOpen };
    case "toggleRight":
      return { ...layout, rightOpen: !layout.rightOpen };
    case "toggleZen":
      return layout.zen ? awake(layout) : { ...layout, zen: { leftOpen: layout.leftOpen, rightOpen: layout.rightOpen }, leftOpen: false, rightOpen: false };
    case "closePanels":
      return { ...layout, leftOpen: false, rightOpen: false };
    case "activity":
      return layout.leftOpen && layout.left === action.panel
        ? { ...layout, leftOpen: false }
        : { ...layout, leftOpen: true, left: action.panel };
    case "openLeft":
      return isMovable(action.panel) && sideOf(layout, action.panel) === "right" ? { ...layout, rightOpen: true, right: action.panel } : { ...layout, leftOpen: true, left: action.panel };
    case "openRight":
      // Callers ask for a view by name; where it sits now is the layout's business.
      return isMovable(action.tab) && sideOf(layout, action.tab) === "left" ? { ...layout, leftOpen: true, left: action.tab } : { ...layout, rightOpen: true, right: action.tab };
    case "moveView": {
      if (sideOf(layout, action.view) === action.to) return layout;
      const moved = layout.moved.includes(action.view) ? layout.moved.filter((view) => view !== action.view) : [...layout.moved, action.view];
      // The side it leaves must not keep showing it, and the side it joins opens on it.
      const left = layout.left === action.view ? DEFAULT_LAYOUT.left : layout.left;
      const right = layout.right === action.view ? DEFAULT_LAYOUT.right : layout.right;
      return action.to === "left" ? { ...layout, moved, right, left: action.view, leftOpen: true } : { ...layout, moved, left, right: action.view, rightOpen: true };
    }
    case "restore":
      return action.layout;
  }
}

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
  const moved = Array.isArray(stored.moved) ? MOVABLE_VIEWS.filter((view) => (stored.moved as unknown[]).includes(view)) : [];
  // A side can only show a view it has: a stored panel that has since moved away falls back.
  const left = pick(stored.left, leftViews({ moved }), DEFAULT_LAYOUT.left);
  const right = pick(stored.right, rightViews({ moved }), DEFAULT_LAYOUT.right);
  return {
    view: pick(stored.view, ["visual", "markdown"] as const, DEFAULT_LAYOUT.view),
    leftOpen: typeof stored.leftOpen === "boolean" ? stored.leftOpen : DEFAULT_LAYOUT.leftOpen,
    left,
    rightOpen: typeof stored.rightOpen === "boolean" ? stored.rightOpen : DEFAULT_LAYOUT.rightOpen,
    right,
    moved,
    zen: parseZen(stored.zen),
  };
}

function parseZen(stored: unknown): Layout["zen"] {
  if (!stored || typeof stored !== "object") return null;
  const { leftOpen, rightOpen } = stored as Record<string, unknown>;
  return typeof leftOpen === "boolean" && typeof rightOpen === "boolean" ? { leftOpen, rightOpen } : null;
}

export const LAYOUT_STORAGE_KEY = "editor-layout";

/** Matches the stylesheet's breakpoint (`_editor.scss`) below which the panels float over the page instead of pushing it (Refresh30, M316). */
export const NARROW_LAYOUT_QUERY = "(max-width: 1200px)";
/** The stylesheet's other reason to float them: a docked side panel has left no room for one beside the page. */
export const NARROW_ROOM_PX = 900;

/** The layout a session opens with: the stored one, except that on a narrow screen, where an
 *  open panel covers the canvas, both panels start closed so the document is what you see first. */
export function openingLayout(stored: Layout, narrow: boolean): Layout {
  return narrow ? { ...stored, leftOpen: false, rightOpen: false, zen: stored.zen && { leftOpen: false, rightOpen: false } } : stored;
}

/** Matches the stylesheet's phone breakpoint for the editor (`_editor.scss`): its own top bar, a toolbar above the keyboard, and the side panel as a sheet. */
export const EDITOR_PHONE_QUERY = "(max-width: 560px)";
