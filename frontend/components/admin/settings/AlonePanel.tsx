"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { DIAL_MEANS, dialRows, loadDials, watchDials, type DialRow } from "../../../lib/agent/dials";
import { failureWords } from "../../../lib/failureWords";
import { useDialChoice } from "../assistant/DialChoice";
import SettingField from "./SettingField";
import ErrorNote from "../../ui/ErrorNote";

/**
 * Settings, AI, Permissions: the dial of every kind of change the owner may leave to the assistant (docs/redesign `Refresh28`,
 * M286, "Do it = drafts only"). Everything else has no dial, because it always asks.
 */
export function AlonePanel() {
  const rows = useSyncExternalStore(watchDials, dialRows, () => null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    loadDials(true).then(
      () => setFailed(null),
      (error) => setFailed(failureWords(error, "What it may do alone couldn’t be read. Reload to try again.")),
    );
  }, []);

  if (!rows) return failed ? <ErrorNote>{failed}</ErrorNote> : null;
  return (
    <section className="ly-pn set-pn" aria-label="What it may do alone">
      <h5 className="ly-pnh">
        <span>What it may do alone</span>
      </h5>
      <p className="set-note">
        For your conversations with it, on drafts and ideas only. It always asks before anything a reader sees, and before it publishes, deletes or
        sends. Routines keep leaving their changes in the inbox.
      </p>
      {rows.map((row) => (
        <AloneRow key={row.tool} row={row} />
      ))}
    </section>
  );
}

function AloneRow({ row }: { row: DialRow }) {
  const { dial, question, error } = useDialChoice(row);
  return (
    <>
      <SettingField
        id={`alone-${row.tool.replace(".", "-")}`}
        label={row.label}
        help={row.changed ? "You chose “Do it”, and how this change works is different since, so it asks again. Choose once more." : DIAL_MEANS[row.dial]}
        error={error}
      >
        {dial}
      </SettingField>
      {question}
    </>
  );
}
