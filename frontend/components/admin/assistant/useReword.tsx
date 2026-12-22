"use client";

import type { ReactNode } from "react";
import { areaProps } from "../../../lib/fieldKinds";
import { typeWords, useReworded, wordsOf, type Reworded } from "../../../lib/agent/reworded";
import type { ToolCall } from "../../../lib/agent/wire";

/**
 * "Edit" on a change that waits for the owner (board M278): the words open in a field in place of the before and after, and Allow then
 * sends the owner's words. Without `editable` the place that keeps the change cannot take other words, so Edit is not offered.
 */
export function useReword(call: ToolCall, editable = true): Reworded & { field: ReactNode; button: { text: string; press: () => void } | null } {
  const reworded = useReworded()(call);
  const suggested = editable ? wordsOf(call) : null;
  const field =
    reworded.draft === null ? null : (
      <textarea
        {...areaProps("text")}
        className="k-inp ag-rw"
        aria-label="The words to put in the draft"
        rows={4}
        value={reworded.draft}
        autoFocus
        onChange={(event) => typeWords(call, event.target.value)}
      />
    );
  const open = reworded.draft !== null;
  return {
    ...reworded,
    field,
    button: suggested === null ? null : { text: open ? "Keep its words" : "Edit", press: () => typeWords(call, open ? null : suggested) },
  };
}
