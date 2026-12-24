"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { leaveAsked } from "../../../lib/agent/askAbout";
import { detachSelection, useAttached } from "../../../lib/agent/attached";
import { setContextRemoved, useContextChips } from "../../../lib/agent/context";
import CloseIcon from "../../ui/CloseIcon";

/**
 * What the assistant is given from the page, one chip for each thing (board "Editor · assistant tab as a thread"). A removed
 * chip stays, crossed out, so it can be put back; while it is off, nothing of it is sent. The words selected with "Ask about
 * this" are a chip too, and removing that one drops them.
 */
export default function ContextChips() {
  const pathname = usePathname();
  useEffect(() => leaveAsked(pathname), [pathname]);
  const chips = useContextChips();
  const attached = useAttached();
  return (
    <>
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          className={`k-chip sm cx${chip.off ? " off" : ""}`}
          aria-pressed={!chip.off}
          data-tip={chip.off ? "Not sent. Press to send it again." : chip.tip}
          onClick={() => setContextRemoved(chip.id, !chip.off)}
        >
          <span className="lk">{chip.label}</span> {!chip.off && <CloseIcon size={11} />}
        </button>
      ))}
      {attached && (
        <button type="button" className="k-chip sm cx" data-tip="Stop telling it about the selection" onClick={detachSelection}>
          <span className="lk">{attached.label}</span> <CloseIcon size={11} />
        </button>
      )}
    </>
  );
}
