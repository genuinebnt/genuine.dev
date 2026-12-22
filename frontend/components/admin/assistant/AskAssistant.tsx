"use client";

import { askAbout, type AskedThing } from "../../../lib/agent/askAbout";
import { useAssistantOn } from "../../../lib/agent/available";

/** The one "Ask the assistant" button lists, cards and days carry. It draws nothing while the assistant is off. */
export default function AskAssistant({ thing, draft, label = "Ask the assistant", className = "k-btn xs" }: { thing: AskedThing; draft: string; label?: string; className?: string }) {
  if (!useAssistantOn()) return null;
  return (
    <button type="button" className={className} onClick={() => askAbout(thing, draft)}>
      {label}
    </button>
  );
}
