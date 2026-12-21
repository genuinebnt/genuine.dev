"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { failureReason } from "../../../lib/admin/client";
import { adminEditFields, type EditKind, type FormValues } from "../../../lib/admin/editWithAi";
import { BULK_CONCURRENCY, BULK_IDLE, MAX_BULK_ITEMS, bulkReducer, pendingSaves, type BulkEvent, type BulkItem, type BulkState, type Decision } from "../../../lib/admin/bulkEditState";
import { useAiGate, type AiGate } from "../../../lib/ai/useAiGate";

export interface BulkEdit {
  state: BulkState;
  gate: AiGate;
  /** More rows than one instruction may run on. */
  tooMany: boolean;
  type: (instruction: string) => void;
  ask: () => void;
  retry: (id: string) => void;
  decide: (key: string, decision: Decision) => void;
  commit: () => void;
  /** Rows a "save" would write now. */
  count: number;
  /** Fields left out of the save because the list changed since the question. */
  stale: number;
}

/**
 * The state behind "Edit with AI" on a list's selected rows: one call per row, a few at a time, each row's answer
 * arriving on its own; Accept or Skip per changed field; and one save for what was not skipped. The list does the
 * saving (`save`), through the same calls its own edit forms use.
 */
export function useBulkEdit({
  kind,
  items,
  save,
}: {
  kind: EditKind;
  items: BulkItem[];
  /** Writes the accepted changes with the list's own save calls; rejects with a message the card shows. */
  save: (saves: { id: string; changes: FormValues }[]) => Promise<void>;
}): BulkEdit {
  const gate = useAiGate("rewrite");
  const [state, dispatch] = useReducer((current: BulkState, event: BulkEvent) => bulkReducer(current, event), BULK_IDLE);
  // Answers from an earlier question must not land in a later one.
  const generation = useRef(0);
  const latest = useRef({ state, items });
  useEffect(() => {
    latest.current = { state, items };
  });

  const askOne = useCallback(
    async (item: BulkItem, instruction: string, mine: number) => {
      if (generation.current !== mine) return;
      dispatch({ type: "asking", id: item.id });
      try {
        const answer = await adminEditFields({ kind, instruction, fields: item.values });
        if (generation.current === mine) dispatch({ type: "answered", id: item.id, answer });
      } catch (error) {
        if (generation.current === mine) dispatch({ type: "failed", id: item.id, message: failureReason(error, "The assistant didn’t answer.") });
      }
    },
    [kind],
  );

  const ask = useCallback(() => {
    const { state: now, items: rows } = latest.current;
    const instruction = now.instruction.trim();
    if (!instruction || rows.length === 0 || rows.length > MAX_BULK_ITEMS) return;
    generation.current += 1;
    const mine = generation.current;
    dispatch({ type: "started", ids: rows.map((row) => row.id) });
    const queue = [...rows];
    const worker = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) await askOne(item, instruction, mine);
    };
    for (let n = 0; n < Math.min(BULK_CONCURRENCY, rows.length); n += 1) void worker();
  }, [askOne]);

  const retry = useCallback(
    (id: string) => {
      const { state: now, items: rows } = latest.current;
      const item = rows.find((row) => row.id === id);
      if (item) void askOne(item, now.instruction.trim(), generation.current);
    },
    [askOne],
  );

  const commit = useCallback(() => {
    const { state: now, items: rows } = latest.current;
    const { saves } = pendingSaves(now, rows);
    dispatch({ type: "saving" });
    save(saves).then(
      () => dispatch({ type: "saved", count: saves.length }),
      (error) => dispatch({ type: "saveFailed", message: failureReason(error, error instanceof Error && error.message ? error.message : "That didn’t save. Try again.") }),
    );
  }, [save]);

  const pending = pendingSaves(state, items);
  const count = pending.saves.reduce((sum, entry) => sum + Object.keys(entry.changes).length, 0);
  return {
    state,
    gate,
    tooMany: items.length > MAX_BULK_ITEMS,
    type: useCallback((instruction: string) => dispatch({ type: "typed", instruction }), []),
    ask,
    retry,
    decide: useCallback((key: string, decision: Decision) => dispatch({ type: "decided", key, decision }), []),
    commit,
    count,
    stale: pending.stale,
  };
}
