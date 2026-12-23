"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { groupByTitle, openItems, parsePassState, passItems, passReducer, passStatuses, type CheckGroup, type PassAction, type PassItem, type PassStatus } from "../../lib/editor/passes";
import { doneMeter } from "../../lib/editor/startPost/recipes";
import type { EditorSession } from "./useEditorSession";

/** A post this short has no passes to take yet: there is nothing to order. */
const MIN_WORDS = 300;

const listeners = new Set<() => void>();
/** What was chosen this visit; the browser's storage only carries it to the next one, and may be blocked. */
const chosen = new Map<string, string>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function read(key: string): string | null {
  try {
    return chosen.get(key) ?? localStorage.getItem(key);
  } catch {
    return null;
  }
}

function keep(key: string, value: string) {
  chosen.set(key, value);
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the passes start over next visit.
  }
  listeners.forEach((listener) => listener());
}

export type Passes = {
  /** The five passes and how each stands; empty while the draft is too short for them or still being read. */
  statuses: PassStatus[];
  current: PassStatus | undefined;
  /** What stops a publish, whatever the pass. */
  blockers: CheckGroup[];
  /** What the current pass asks to look at, or everything while there are no passes. */
  shown: PassItem[];
  /** How many findings are of an ignored kind. */
  ignored: number;
  dispatch: (action: PassAction) => void;
};

/**
 * "Edit in passes" (board A4, N12) for this draft: which pass the writer is in, what is left in each and what was ignored, the same
 * wherever it is shown and kept per draft in this browser.
 */
export function usePasses(session: EditorSession): Passes {
  const { checks, tab, stats, fields } = session;
  const key = `passes:${tab}`;
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  const state = useMemo(() => parsePassState(raw), [raw]);
  const dispatch = useCallback((action: PassAction) => keep(key, JSON.stringify(passReducer(parsePassState(read(key)), action))), [key]);

  const recipes = session.startPost.recipes;
  const needs = useMemo<PassItem[]>(() => {
    const recipe = recipes.find((candidate) => candidate.id === fields.postKind);
    if (!recipe || stats.words < MIN_WORDS) return [];
    return doneMeter(recipe, session.markdown(), null)
      .filter((result) => result.state === "missing")
      .map((result) => ({ id: `need-${result.need.id}`, kind: "need", pass: "structure", title: `The ${recipe.name.toLowerCase()} recipe still needs: ${result.need.label}`, detail: "Nothing in the draft says it yet", check: null }));
    // The markdown is read when the checks settle, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipes, fields.postKind, stats.words, checks]);

  const blockers = useMemo(() => groupByTitle(passItems(checks.filter((check) => check.severity === "error"))), [checks]);
  const items = useMemo(() => passItems(checks.filter((check) => check.severity !== "error"), needs), [checks, needs]);
  const open = openItems(items, state);
  const inPasses = stats.words >= MIN_WORDS && session.rendered !== null;
  const statuses = inPasses ? passStatuses(items, state) : [];
  const current = statuses.find((status) => status.state === "on");
  const shown = !inPasses ? Object.values(open).flat() : current ? open[current.id] : [];
  return { statuses, current, blockers, shown, ignored: items.filter((item) => state.ignoredKinds.includes(item.kind)).length, dispatch };
}
