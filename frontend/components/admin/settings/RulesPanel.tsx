"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listMemories } from "../../../lib/agent/memory";
import { loadStyleSheet, sheetSize } from "../../../lib/agent/styleSheet";
import SettingField from "./SettingField";

/** The rules the assistant always follows, kept where they are written: how much there is of each, and the way there. */
export function RulesPanel() {
  const [sheet, setSheet] = useState<string | null>(null);
  const [notes, setNotes] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // The rows lead to the page either way, so a count that cannot be read is only left out.
    loadStyleSheet(controller.signal).then((text) => setSheet(sheetSize(text)), () => {});
    listMemories("", false, controller.signal).then((rows) => setNotes(rows.length), () => {});
    return () => controller.abort();
  }, []);

  return (
    <section className="ly-pn set-pn" aria-label="Rules it always follows">
      <h5 className="ly-pnh">
        <span>Rules it always follows</span>
      </h5>
      <SettingField id="style-sheet" label="Style sheet" help={sheet ? `${sheet} used` : "A short text it always has in front of it"}>
        <Link className="set-btn" href="/admin/assistant/memory" aria-label="Open the style sheet">
          Open
        </Link>
      </SettingField>
      <SettingField id="notes" label="Notes" help={notes === null ? "What you asked it to remember" : `${notes} remembered`}>
        <Link className="set-btn" href="/admin/assistant/memory" aria-label="Open the notes">
          Open
        </Link>
      </SettingField>
    </section>
  );
}
