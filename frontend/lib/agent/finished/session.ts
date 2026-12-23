import type { ToolCall } from "../wire";
import { reasonGiven, tellChange, type Told } from "./kinds";
import type { Apart, Finished, Place } from "./read";

export type View = "Finished" | "Changes" | "Original";
export const VIEWS: View[] = ["Finished", "Changes", "Original"];

/** One suggestion as the screen lists it. */
export type Item = Told & {
  id: string;
  /** What the owner reads under the name: the assistant's reason, or what the change is. */
  reason: string;
};

/** What became of a change after Apply. */
export type Outcome =
  | { state: "sending" }
  /** In the draft, or taken back out of it; `head` is what Undo and Redo are sent for. */
  | { state: "made"; head: string; inEffect: boolean; /** False where there is nowhere to put the old words back. */ canUndo: boolean }
  /** Accepted for a live post: it waits in the editor. */
  | { state: "staged" }
  | { state: "failed"; reason: string };

export type Session = {
  view: View;
  selected: string | null;
  items: Item[];
  /** `true` keeps it, `false` leaves it out, `null` is not decided. */
  keep: Record<string, boolean | null>;
  outcomes: Record<string, Outcome>;
};

export const emptySession: Session = { view: "Finished", selected: null, items: [], keep: {}, outcomes: {} };

export type Action =
  /** The first look at some suggestions, all of them in the text. */
  | { t: "read"; items: Item[] }
  /** These were answered somewhere else. */
  | { t: "gone"; ids: string[] }
  | { t: "view"; view: View }
  | { t: "select"; id: string }
  | { t: "step"; by: 1 | -1 }
  | { t: "keep"; id: string; keep: boolean }
  | { t: "outcome"; ids: string[]; outcome: Outcome | null };

/** Whether the change is in the draft, or on its way there. */
export const isIn = (session: Session, id: string): boolean => {
  const outcome = session.outcomes[id];
  return outcome?.state === "made" ? outcome.inEffect : outcome?.state === "sending" || outcome?.state === "staged";
};

/** Whether anything has been applied and still stands: the screen then says what was done instead of what will be. */
export const isApplied = (session: Session): boolean => session.items.some((item) => isIn(session, item.id));

/** Whether the change is in the text on screen: before Apply all but the left out ones, after it the ones that were made. */
export const isShown = (session: Session, id: string): boolean => (isApplied(session) ? isIn(session, id) : session.keep[id] !== false);

export const undecided = (session: Session): Item[] => session.items.filter((item) => session.keep[item.id] === null && !isIn(session, item.id));

/** What Apply would send now. A change that is not in the text (`apart`) is never sent: the owner has not read it there. */
export const toApply = (session: Session, apart: Apart[]): Item[] => {
  const out = new Set(apart.map((one) => one.change));
  return session.items.filter((item) => session.keep[item.id] === true && !out.has(item.id) && !isIn(session, item.id));
};

export function reduceSession(session: Session, action: Action): Session {
  switch (action.t) {
    case "read": {
      const known = new Set(session.items.map((item) => item.id));
      const fresh = action.items.filter((item) => !known.has(item.id));
      if (fresh.length === 0) return session;
      const items = [...session.items, ...fresh];
      const keep = { ...session.keep, ...Object.fromEntries(fresh.map((item) => [item.id, item.kind === "small" ? true : null])) };
      return { ...session, items, keep, selected: session.selected ?? (items.find((item) => keep[item.id] === null) ?? items[0]).id };
    }
    case "gone": {
      const gone = new Set(action.ids);
      const items = session.items.filter((item) => !gone.has(item.id));
      if (items.length === session.items.length) return session;
      return { ...session, items, selected: session.selected && gone.has(session.selected) ? (items[0]?.id ?? null) : session.selected };
    }
    case "view":
      return { ...session, view: action.view };
    case "select":
      return { ...session, selected: action.id };
    case "step": {
      const count = session.items.length;
      if (count === 0) return session;
      const at = session.items.findIndex((item) => item.id === session.selected);
      return { ...session, selected: session.items[(at + action.by + count) % count].id };
    }
    case "keep": {
      const keep = { ...session.keep, [action.id]: action.keep };
      // On to the next one that waits for an answer; the last one stays in view.
      const at = session.items.findIndex((item) => item.id === action.id);
      const order = [...session.items.slice(at + 1), ...session.items.slice(0, at)];
      const next = order.find((item) => keep[item.id] === null && !isIn(session, item.id));
      return { ...session, keep, selected: next?.id ?? action.id };
    }
    case "outcome": {
      const outcomes = { ...session.outcomes };
      for (const id of action.ids) {
        if (action.outcome) outcomes[id] = action.outcome;
        else delete outcomes[id];
      }
      return { ...session, outcomes };
    }
  }
}

/** `calls` as the screen lists them, from the top of the post to its end; what is not in the text comes last. */
export function itemsOf(calls: (Pick<ToolCall, "tool" | "args"> & { id: string; doubted?: boolean })[], finished: Finished): Item[] {
  const placed = new Map<string, Place[]>();
  for (const place of finished.places) placed.set(place.change, [...(placed.get(place.change) ?? []), place]);
  const apart = new Set(finished.apart.map((one) => one.change));
  const rank = (id: string) => {
    const at = finished.places.findIndex((place) => place.change === id);
    return at < 0 ? finished.places.length : at;
  };
  return calls
    .map((call): Item => {
      const told = tellChange(call, placed.get(call.id) ?? [], finished.body);
      // The checker still has something to say about it, or it is about words another one changes: never small.
      const kind = call.doubted || apart.has(call.id) ? "look" : told.kind;
      return { ...told, kind, id: call.id, reason: reasonGiven(call) ?? told.why };
    })
    .sort((a, b) => rank(a.id) - rank(b.id));
}
