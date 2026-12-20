// The assistant's floating panel as a small state machine (docs/AGENT-PLAN.md §52). The panel lives in the admin shell, so this is
// plain data: which of its states it is in, whether it is pinned, where it sits, and how big each state is. No DOM here.

import { PHONE_MAX_WIDTH } from "../phone";
import { clampPoint, EDGE_PX, type Place, type Point, type Size, type Viewport } from "./placement";

export type PanelMode = "launcher" | "compact" | "expanded";

export type PanelState = {
  mode: PanelMode;
  /** A pinned panel keeps its state when the owner moves to another admin page; an unpinned one goes back to the launcher. */
  pinned: boolean;
  /** Where its top left corner is, as a share of the free range (so a resize never loses it). */
  place: Place;
};

export type PanelAction =
  | { type: "open" }
  | { type: "minimise" }
  | { type: "toggleExpanded" }
  | { type: "togglePin" }
  | { type: "moveTo"; place: Place }
  | { type: "navigated" }
  | { type: "reset" }
  /** Takes a stored state whole, so applying it twice (a remount) changes nothing. */
  | { type: "restore"; state: PanelState };

/** Bottom right, where the reading companion is not (it lives on the public site). */
export const DEFAULT_PLACE: Place = { fx: 1, fy: 1 };

export const DEFAULT_STATE: PanelState = { mode: "launcher", pinned: true, place: DEFAULT_PLACE };

/** The compact panel's size and the room the expanded one may take. */
export const COMPACT: Size = { width: 360, height: 520 };
export const EXPANDED_MAX: Size = { width: 720, height: 0 };
export const LAUNCHER: Size = { width: 44, height: 44 };
/** Within this distance of an edge a dragged panel settles against it. */
export const SNAP_PX = 24;

/** At the phone width the panel is a bottom sheet and cannot be placed freely. */
export function isPhone(vp: Viewport): boolean {
  return vp.width <= PHONE_MAX_WIDTH;
}

/** The size of each state in this viewport: never larger than the room there is. */
export function sizeOf(mode: PanelMode, vp: Viewport): Size {
  const room = { width: Math.max(0, vp.width - 2 * EDGE_PX), height: Math.max(0, vp.height - vp.top - 2 * EDGE_PX) };
  switch (mode) {
    case "launcher":
      return LAUNCHER;
    case "compact":
      return { width: Math.min(COMPACT.width, room.width), height: Math.min(COMPACT.height, room.height) };
    case "expanded":
      return { width: Math.min(EXPANDED_MAX.width, room.width), height: Math.round(room.height * 0.8) };
  }
}

export function reduce(state: PanelState, action: PanelAction): PanelState {
  switch (action.type) {
    case "open":
      return state.mode === "launcher" ? { ...state, mode: "compact" } : state;
    case "minimise":
      return state.mode === "launcher" ? state : { ...state, mode: "launcher" };
    case "toggleExpanded":
      if (state.mode === "launcher") return { ...state, mode: "compact" };
      return { ...state, mode: state.mode === "compact" ? "expanded" : "compact" };
    case "togglePin":
      return { ...state, pinned: !state.pinned };
    case "moveTo":
      return { ...state, place: action.place };
    case "navigated":
      return state.pinned || state.mode === "launcher" ? state : { ...state, mode: "launcher" };
    case "reset":
      return { ...state, place: DEFAULT_PLACE };
    case "restore":
      return action.state;
  }
}

/**
 * Where a released drag settles: against the nearest edge when within {@link SNAP_PX} of it (both edges at a corner), and
 * otherwise exactly where it was let go, kept inside the viewport.
 */
export function snapPoint(point: Point, size: Size, vp: Viewport): Point {
  const clamped = clampPoint(point, size, vp);
  const left = EDGE_PX;
  const top = vp.top + EDGE_PX;
  const right = vp.width - size.width - EDGE_PX;
  const bottom = vp.height - size.height - EDGE_PX;
  const pull = (value: number, low: number, high: number) => (Math.abs(value - low) <= SNAP_PX ? low : Math.abs(value - high) <= SNAP_PX ? Math.max(low, high) : value);
  return { x: pull(clamped.x, left, right), y: pull(clamped.y, top, bottom) };
}

const STORAGE_KEY = "genuine:assistant.panel";

const MODES: PanelMode[] = ["launcher", "compact", "expanded"];

/** A stored state, or null for anything that is not one. A stored open state is only trusted for a pinned panel. */
export function parseState(raw: string | null): PanelState | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const { mode, pinned, place } = value as Record<string, unknown>;
    if (typeof pinned !== "boolean" || !MODES.includes(mode as PanelMode)) return null;
    if (!place || typeof place !== "object") return null;
    const { fx, fy } = place as Record<string, unknown>;
    const inRange = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1;
    if (!inRange(fx) || !inRange(fy)) return null;
    return { mode: pinned ? (mode as PanelMode) : "launcher", pinned, place: { fx, fy } };
  } catch {
    return null;
  }
}

export function readState(): PanelState | null {
  try {
    return parseState(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeState(state: PanelState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Blocked storage: the panel still works, it just forgets.
  }
}
