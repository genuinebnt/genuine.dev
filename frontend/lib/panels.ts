/**
 * A page's side panels (contents, rails, inspectors): what the owner asked for on each kind of page, shown or hidden.
 * The header's two icons, ⌘\ and ⌥⌘\ write it; the stylesheet reads it from `data-panel-left` / `data-panel-right` on
 * <html> (`_panels.scss`). A layout may still leave a panel out for lack of room: asking for it then opens it over the
 * page (`PanelToggles`).
 *
 * A panel is any element with `data-panel="left|right"` whose frame marks its centre column `data-panel-main`.
 */

import { roomWidth } from "./room";

export type Side = "left" | "right";
export type PanelChoice = "on" | "off";
export type PanelChoices = Partial<Record<Side, PanelChoice>>;

export const PANEL_STORAGE_KEY = "genuine:panels";
/** Asks the header to bring a panel into view: `detail` is the panel's element. */
export const REVEAL_PANEL_EVENT = "genuine:reveal-panel";

/**
 * The kind of page a choice is remembered for, so every article shares one and the Library another.
 * The boot script carries this function's source, so it must not use anything outside itself.
 */
export function panelKind(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "admin") return parts[1] === "settings" || parts[1] === "analytics" || parts[1] === "calendar" ? "admin/" + parts[1] : "admin/library";
  if (parts[0] === "writing" && parts[1]) return "article";
  return parts[0] || "home";
}

/**
 * Puts the choices for a kind of page on <html>. An article with no choice of its own follows the owner's
 * "Panels on articles" (`data-post-rails`). Self-contained for the same reason as `panelKind`.
 */
export function applyPanelChoices(root: HTMLElement, kind: string, stored: string | null): void {
  let own: Record<string, unknown> = {};
  try {
    const all = JSON.parse(stored || "{}");
    if (all && typeof all[kind] === "object" && all[kind]) own = all[kind];
  } catch {
    // A broken value reads as no choice.
  }
  const rails = kind === "article" ? root.dataset.postRails : undefined;
  const sides = [
    ["panelLeft", own.left, rails === "none" || rails === "right"],
    ["panelRight", own.right, rails === "none" || rails === "contents-only"],
  ] as const;
  for (let i = 0; i < sides.length; i++) {
    const name = sides[i][0];
    const chosen = sides[i][1];
    if (chosen === "on" || chosen === "off") root.dataset[name] = chosen;
    else if (sides[i][2]) root.dataset[name] = "off";
    else delete root.dataset[name];
  }
}

function stored(): string | null {
  try {
    return localStorage.getItem(PANEL_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Choices made while storage is blocked still hold for the visit. */
let unsaved: string | null = null;

export function applyPanels(pathname: string): void {
  applyPanelChoices(document.documentElement, panelKind(pathname), unsaved ?? stored());
}

export function choosePanel(pathname: string, side: Side, choice: PanelChoice): void {
  const kind = panelKind(pathname);
  let all: Record<string, PanelChoices> = {};
  try {
    all = JSON.parse((unsaved ?? stored()) || "{}") as Record<string, PanelChoices>;
  } catch {
    // Starts again from nothing.
  }
  const next = JSON.stringify({ ...all, [kind]: { ...all[kind], [side]: choice } });
  try {
    localStorage.setItem(PANEL_STORAGE_KEY, next);
    unsaved = null;
  } catch {
    unsaved = next;
  }
  applyPanels(pathname);
}

/** The panel of a side on the page being shown, if it has one. */
export function findPanel(side: Side): HTMLElement | null {
  return document.querySelector<HTMLElement>(`main [data-panel="${side}"]`);
}

/**
 * Whether a panel is on the page where the reader can see it: beside the centre column or above it. A layout with no
 * room drops it under the content or leaves it out, and both count as not shown.
 */
export function panelInPlace(panel: HTMLElement): boolean {
  if (!panel.getClientRects().length || getComputedStyle(panel).visibility === "hidden") return false;
  const box = panel.getBoundingClientRect();
  // A drawer parked off the side of the window (the graph's, on a narrow one).
  if (box.right <= 0 || box.left >= roomWidth()) return false;
  const centre = panel.parentElement?.querySelector(":scope > [data-panel-main]");
  return !centre || box.top < centre.getBoundingClientRect().bottom - 1;
}

/** Brings the panel holding `element` into view, for a key or a click that needs what is in it. */
export function revealPanelOf(element: Element | null): void {
  const panel = element?.closest<HTMLElement>("[data-panel]");
  if (panel && !panel.dataset.over && !panelInPlace(panel)) window.dispatchEvent(new CustomEvent(REVEAL_PANEL_EVENT, { detail: panel }));
}

/** Changes the layout with a soft cross-fade where the browser can, and the reader has not asked for less motion. */
export function withPanelTransition(change: () => void): void {
  const still = document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && "startViewTransition" in document) document.startViewTransition(change);
  else change();
}
