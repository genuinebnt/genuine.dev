"use client";

import { useState } from "react";
import { useCompanionReady } from "../../hooks/useCompanionReady";
import AskCard from "./AskCard";

const STARTERS = ["How consensus protocols work", "Writing fast Rust"];

/**
 * "Make me a path" on Discover (board 28, M287): a dashed card that opens into one line, "what do you want to learn?", and
 * answers with three to six posts in reading order, each linked. Nothing is drawn while the companion is off.
 */
export default function MakePathCard() {
  const ready = useCompanionReady();
  const [open, setOpen] = useState(false);
  if (!ready) return null;
  if (!open) {
    return (
      <button type="button" className="ag-ghost ag-path" onClick={() => setOpen(true)}>
        <b>✦ Make me a path · Discover</b>
      </button>
    );
  }
  return (
    <AskCard
      about="Make me a path"
      tile="make-path"
      kicker="✦ Make me a path"
      placeholder="What do you want to learn?"
      starters={STARTERS}
      request={(goal) => ({ task: "path", question: goal })}
    />
  );
}
