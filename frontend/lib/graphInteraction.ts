/**
 * The graph workspace's interaction state machine: which mode is open, which page is
 * selected, and the route being picked. Pure, so every transition is testable and the
 * component only dispatches events and renders the state.
 */

import type { GraphMode } from "./graphView";

/** `from` and `to` wait for a click on the canvas; null means no pick is in progress. */
export type Picking = "from" | "to" | null;

export type Interaction = {
  mode: GraphMode;
  selected: string | null;
  pathFrom: string;
  pathTo: string;
  picking: Picking;
};

export type InteractionEvent =
  | { type: "mode"; mode: GraphMode }
  | { type: "select"; slug: string | null }
  /** Begin picking both ends of a route on the canvas. */
  | { type: "pick-route" }
  /** Begin a route at `slug`, waiting for the second click. */
  | { type: "route-from"; slug: string }
  /** Both ends chosen outside the canvas (the selects, or a shared link). */
  | { type: "set-route"; from: string; to: string }
  | { type: "clear" };

export function initialInteraction(selected: string | null): Interaction {
  return { mode: "start", selected, pathFrom: "", pathTo: "", picking: null };
}

export function interact(state: Interaction, event: InteractionEvent): Interaction {
  switch (event.type) {
    case "mode":
      return { ...state, mode: event.mode, picking: event.mode === "path" ? state.picking : null };
    case "select":
      return state.picking ? pickOnCanvas(state, event.slug) : selectPage(state, event.slug);
    case "pick-route":
      return { ...state, mode: "path", pathFrom: "", pathTo: "", picking: "from" };
    case "route-from":
      return { ...state, mode: "path", pathFrom: event.slug, pathTo: "", picking: "to" };
    case "set-route":
      return { ...state, mode: "path", pathFrom: event.from, pathTo: event.to, picking: null };
    case "clear":
      return { ...state, selected: null, picking: null };
  }
}

/** Choosing a page from the starting points explores around it. */
function selectPage(state: Interaction, slug: string | null): Interaction {
  return { ...state, selected: slug, mode: slug && state.mode === "start" ? "neighbours" : state.mode };
}

function pickOnCanvas(state: Interaction, slug: string | null): Interaction {
  // A click on empty canvas abandons the pick.
  if (!slug) return { ...state, picking: null };
  if (state.picking === "from") return { ...state, selected: slug, pathFrom: slug, pathTo: "", picking: "to" };
  // The route needs two different ends; keep waiting.
  if (slug === state.pathFrom) return state;
  return { ...state, selected: slug, pathTo: slug, picking: null };
}

/** A route can be traced once both ends are set and differ. */
export function routeEnds(state: Interaction): { from: string; to: string } | null {
  return state.pathFrom && state.pathTo && state.pathFrom !== state.pathTo ? { from: state.pathFrom, to: state.pathTo } : null;
}
