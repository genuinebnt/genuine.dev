"use client";

import { useState } from "react";
import { suggestTopic } from "../../lib/api";
import LineIcon from "../ui/LineIcon";

/** The empty search's "Suggest it as a topic": the unfound query goes to the owner. */
export function SuggestTopic({ query }: { query: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  return (
    <button
      type="button"
      className="k-btn"
      disabled={state === "sending" || state === "sent"}
      onClick={() => {
        setState("sending");
        void suggestTopic(query).then((ok) => setState(ok ? "sent" : "failed"));
      }}
    >
      {state === "sent" ? <><LineIcon name="check" size={13} /> Suggested</> : state === "failed" ? "Couldn't send, try again" : "Suggest it as a topic"}
    </button>
  );
}
