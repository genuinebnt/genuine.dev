import { useSyncExternalStore } from "react";
import { parseFloatBox, type FloatBox } from "./box";

/** A pane's box, and the box it had before Expand so Shrink can give it back. */
export type Placed = { box: FloatBox; compact?: FloatBox };

type Saved = { last: Placed | null; scopes: Record<string, Placed> };

function parsePlaced(value: unknown): Placed | null {
  if (typeof value !== "object" || value === null) return null;
  const box = parseFloatBox((value as { box?: unknown }).box);
  if (!box) return null;
  return { box, compact: parseFloatBox((value as { compact?: unknown }).compact) ?? undefined };
}

/** What storage held: tolerant of anything hand-edited or cut off, which simply starts over. */
export function parseSaved(raw: string | null): Saved {
  const empty: Saved = { last: null, scopes: {} };
  if (!raw) return empty;
  try {
    const value = JSON.parse(raw) as { last?: unknown; scopes?: unknown };
    const scopes: Record<string, Placed> = {};
    if (typeof value.scopes === "object" && value.scopes !== null) {
      for (const [scope, placed] of Object.entries(value.scopes)) {
        const parsed = parsePlaced(placed);
        if (parsed) scopes[scope] = parsed;
      }
    }
    return { last: parsePlaced(value.last), scopes };
  } catch {
    return empty;
  }
}

/**
 * Where a floating pane was left, remembered for each kind of page (the editor can keep the pane in a different place from the
 * Library) and for the pane as a whole: a kind of page it has not been placed on yet starts where it was last left.
 */
export function createPlacements(storageKey: string) {
  let saved: Saved = { last: null, scopes: {} };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  return {
    /** Reads what an earlier visit left. Called once the page has mounted, so the server and the first client render agree. */
    restore() {
      try {
        saved = parseSaved(localStorage.getItem(storageKey));
        emit();
      } catch {
        // Storage blocked: the pane starts in its default place.
      }
    },
    place(scope: string, next: Placed) {
      saved = { last: next, scopes: { ...saved.scopes, [scope]: next } };
      try {
        localStorage.setItem(storageKey, JSON.stringify(saved));
      } catch {
        // Private mode: the place holds for this visit only.
      }
      emit();
    },
    get(scope: string): Placed | null {
      return saved.scopes[scope] ?? saved.last;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type Placements = ReturnType<typeof createPlacements>;

/** Re-renders when the pane's place for `scope` changes; null until it has been placed. */
export function usePlaced(placements: Placements, scope: string): Placed | null {
  return useSyncExternalStore(placements.subscribe, () => placements.get(scope), () => null);
}
