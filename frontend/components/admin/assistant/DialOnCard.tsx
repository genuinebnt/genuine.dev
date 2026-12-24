"use client";

import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { DIAL_MEANS, dialRows, DIALS, loadDials, watchDials, type DialRow } from "../../../lib/agent/dials";
import Chevron from "./Chevron";
import { useDialChoice } from "./DialChoice";

/** The owner's choice for a kind of change, for the card that proposes one; null for a change that always asks. */
export function useDialOf(tool: string): DialRow | null {
  const rows = useSyncExternalStore(watchDials, dialRows, () => null);
  useEffect(() => {
    // A card works without its dial, so a list that cannot be read only leaves the label out.
    loadDials().catch(() => {});
  }, []);
  return rows?.find((row) => row.tool === tool) ?? null;
}

/**
 * On a proposed change: a small label saying which of the three applies, which opens the dial for this kind of change in the card
 * (docs/redesign `Refresh28`, M286). "Do it" here is "always allow this" (docs/AGENT-PLAN.md §59).
 */
export default function DialOnCard({ row }: { row: DialRow }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const { dial, question, error } = useDialChoice(row);
  return (
    <>
      <button type="button" className="dial-at" aria-expanded={open} aria-controls={id} data-tip="What it may do alone" onClick={() => setOpen(!open)}>
        {DIALS.find((one) => one.value === row.dial)?.label}
        <Chevron />
      </button>
      <div id={id} className="dial-in" hidden={!open}>
        <p>
          <b>{row.label}.</b>{" "}
          {row.dial === "do" ? "It asked this time because it had read words you did not write." : DIAL_MEANS[row.dial]} A choice here counts from your next message.
        </p>
        {dial}
        {question}
        {error && <p role="alert">{error}</p>}
      </div>
    </>
  );
}
