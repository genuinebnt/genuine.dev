"use client";

import { Fragment, useEffect, useState } from "react";
import type { ChangeEntry } from "../../lib/changes";
import { markChangesSeen, unseenChanges } from "../../lib/changesSeen";
import { changeDay } from "../../lib/changes";
import { ChangeNoteText } from "./ChangeNotes";

/**
 * The board's "Updated since you read it" callout: the notes written since this reader was
 * last here. Opening the page marks them seen, so it shows once.
 */
export function UpdatedSinceRead({ slug, changes }: { slug: string; changes: ChangeEntry[] }) {
  const [unseen, setUnseen] = useState<ChangeEntry[]>([]);
  useEffect(() => {
    setUnseen(unseenChanges(slug, changes));
    markChangesSeen(slug);
  }, [slug, changes]);
  if (unseen.length === 0) return null;
  return (
    <div className="callout callout-info post-updated">
      <div className="ctitle">Updated since you read it · {changeDay(unseen[0].date)}</div>
      <p>
        {unseen.map((change) => (
          <Fragment key={change.id}>
            <ChangeNoteText note={change.note} />{" "}
          </Fragment>
        ))}
        <a href="#changes">See the changes →</a>
      </p>
    </div>
  );
}
