"use client";

import { useEffect, useRef } from "react";
import { bannerOf } from "../../../lib/agent/presence/words";
import { plural } from "../../../lib/plural";
import type { EditorSession } from "../useEditorSession";
import { PresenceBanner } from "./PresenceBanner";
import { PresenceCursor, type CursorHandle } from "./PresenceCursor";
import { usePresence } from "./usePresence";

/**
 * The assistant's presence over the draft: the banner, its pointer and what it announces (docs/AGENT-PLAN.md §32). Sits in the
 * canvas pane, so the banner stays put while the page scrolls under it.
 */
export function PresenceLayer({ session, phone }: { session: EditorSession; phone: boolean }) {
  const cursor = useRef<CursorHandle>(null);
  const banner = useRef<HTMLDivElement>(null);
  const { phase, said, press } = usePresence(session, cursor, phone);
  const shown = phase ? bannerOf(phase) : null;

  // An undo that finished where the banner cannot be seen is also said as a toast (board "Toast, if you scrolled away").
  const { notify } = session;
  const told = useRef("");
  useEffect(() => {
    if (phase?.kind !== "undone" || told.current === `${phase.run}`) return;
    told.current = `${phase.run}`;
    const box = banner.current?.getBoundingClientRect();
    const on = box ? document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2) : null;
    if (on && banner.current?.contains(on)) return;
    notify({ icon: "undo", tone: "var(--vio)", text: `Run ${phase.run} undone`, detail: `${plural(phase.changes, "change")} put back`, action: { label: "Redo", run: () => press("redo") } });
  }, [phase, notify, press]);

  return (
    <>
      <div className="pr-slot">{shown && <PresenceBanner ref={banner} banner={shown} onPress={press} />}</div>
      <span className="k-spoken" role="status">
        {said}
      </span>
      <PresenceCursor ref={cursor} />
    </>
  );
}
