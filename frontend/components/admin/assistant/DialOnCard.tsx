"use client";

import { useEffect, useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { DIAL_MEANS, dialRows, DIALS, loadDials, watchDials, type DialRow } from "../../../lib/agent/dials";
import Chevron from "./Chevron";
import { useDialChoice } from "./DialChoice";
import ErrorNote from "../../ui/ErrorNote";

/** The owner's choice for a kind of change; null for a change that always asks. */
function useDialOf(tool: string): DialRow | null {
  const rows = useSyncExternalStore(watchDials, dialRows, () => null);
  useEffect(() => {
    // A card works without its dial, so a list that cannot be read only leaves the label out.
    loadDials().catch(() => {});
  }, []);
  return rows?.find((row) => row.tool === tool) ?? null;
}

/**
 * On a proposed change: a small label for its head saying which of the three applies, and under the head the dial for this kind of
 * change that the label opens (docs/redesign `Refresh28`, M286). "Do it" here is "always allow this" (docs/AGENT-PLAN.md §59).
 * Both are null for a change that always asks.
 */
export function useDialOnCard(tool: string): { label: ReactNode; opened: ReactNode } {
  const row = useDialOf(tool);
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!row) return { label: null, opened: null };
  return {
    label: (
      <button type="button" className="dial-at" aria-expanded={open} aria-controls={open ? id : undefined} data-tip="What it may do alone" onClick={() => setOpen(!open)}>
        {DIALS.find((one) => one.value === row.dial)?.label}
        <Chevron />
      </button>
    ),
    opened: open && <DialInCard id={id} row={row} />,
  };
}

function DialInCard({ id, row }: { id: string; row: DialRow }) {
  const { dial, question, error } = useDialChoice(row);
  return (
    <div id={id} className="dial-in">
      <p>
        <b>{row.label}.</b>{" "}
        {row.dial === "do" ? "It asked this time because it had read words you did not write." : DIAL_MEANS[row.dial]} A choice here counts from your next message.
      </p>
      {dial}
      {question}
      {error && <ErrorNote>{error}</ErrorNote>}
    </div>
  );
}
