"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { failureReason } from "../../../lib/admin/client";
import { FIELD_LABEL, adminEditFields, type EditKind, type FormValues } from "../../../lib/admin/editWithAi";
import { IDLE, editReducer, planApply, planUndo, tickedRows, type EditEvent, type EditState } from "../../../lib/admin/editWithAiState";
import { useAiGate, type AiGate } from "../../../lib/ai/useAiGate";

export interface EditWithAi {
  state: EditState;
  gate: AiGate;
  type: (instruction: string) => void;
  ask: () => void;
  tick: (field: string) => void;
  apply: () => void;
  undo: () => void;
  discard: () => void;
}

/**
 * The state behind one "Edit with AI" field on an admin form. It asks the server for new words, keeps the owner's ticks, and
 * hands what is ticked to the form's own setter; it never saves. `values` are the form's fields as they are now.
 */
export function useEditWithAi({
  kind,
  values,
  onChange,
  context,
}: {
  kind: EditKind;
  values: FormValues;
  /** Writes these fields into the form (and nowhere else); the form's Save keeps them. */
  onChange: (changes: FormValues) => void;
  /** Background the instruction may need, never edited. A function is read when the question is asked, so a long draft is not rebuilt on every render. */
  context?: string | (() => string);
}): EditWithAi {
  const gate = useAiGate("rewrite");
  const labels = FIELD_LABEL[kind];
  const [state, dispatch] = useReducer((current: EditState, event: EditEvent) => editReducer(current, event, labels), IDLE);
  // The card acts on the form as it is when the button is pressed, not as it was when the question was asked.
  const latest = useRef({ state, values });
  useEffect(() => {
    latest.current = { state, values };
  });

  const ask = useCallback(() => {
    const { state: now, values: form } = latest.current;
    const instruction = now.instruction.trim();
    if (!instruction || now.phase === "asking") return;
    dispatch({ type: "asked" });
    adminEditFields({ kind, instruction, fields: form, context: typeof context === "function" ? context() : context }).then(
      (answer) => dispatch({ type: "answered", answer }),
      (error) => dispatch({ type: "failed", message: failureReason(error, "The assistant didn’t answer. Try again in a moment.") }),
    );
  }, [kind, context]);

  const apply = useCallback(() => {
    const { state: now, values: form } = latest.current;
    if (now.phase !== "answered") return;
    const { write, stale } = planApply(now.rows, form);
    if (write.length > 0) onChange(Object.fromEntries(write.map((change) => [change.field, change.after])));
    dispatch({ type: "applied", applied: write, stale });
  }, [onChange]);

  const undo = useCallback(() => {
    const { state: now, values: form } = latest.current;
    if (now.phase !== "applied") return;
    const { restore, kept } = planUndo(now.applied, form);
    if (Object.keys(restore).length > 0) onChange(restore);
    dispatch({ type: "undone", kept });
  }, [onChange]);

  return {
    state,
    gate,
    type: useCallback((instruction: string) => dispatch({ type: "typed", instruction }), []),
    ask,
    tick: useCallback((field: string) => dispatch({ type: "ticked", field }), []),
    apply,
    undo,
    discard: useCallback(() => dispatch({ type: "discarded" }), []),
  };
}

/** How many fields Apply would write now. */
export const tickedCount = (state: EditState): number => (state.phase === "answered" ? tickedRows(state.rows).length : 0);
