"use client";

import type { CSSProperties } from "react";
import type { PassId } from "../../lib/editor/passes";
import { readinessOf, type Missing } from "../../lib/editor/readiness";
import type { EditorSession } from "./useEditorSession";
import type { Passes } from "./usePasses";
import LineIcon from "../ui/LineIcon";

/** The ring's circumference, so a fraction of it can be drawn as a dash. */
const RING_RADIUS = 15;
const RING = 2 * Math.PI * RING_RADIUS;

/**
 * Whether the document can go out, said the same way at the top of the Document and the Checks tab: a ring that fills as the passes
 * are cleared, the answer in words, and the five passes, each a step to press. `missing` are the fields still to fill, each a jump
 * to it; `onOpen` makes the head lead to what was found.
 */
export function ReadyCard({ session, passes, onPass, missing = [], onJump, onOpen }: { session: EditorSession; passes: Passes; onPass: (pass: PassId) => void; missing?: Missing[]; onJump?: (item: Missing) => void; onOpen?: () => void }) {
  const ready = readinessOf(session.checks);
  // Until the first render settles the directive and link checks haven't run; "ready" would be a guess.
  const checking = session.rendered === null;
  const { statuses } = passes;
  const clear = statuses.filter((status) => status.left === 0).length;
  const filled = checking ? 0 : statuses.length > 0 ? clear / statuses.length : ready.blockers > 0 ? 0 : 1;
  const detail = [ready.detail, statuses.length > 0 && `${clear} of ${statuses.length} passes clear`].filter(Boolean).join(" · ");
  const head = (
    <>
      <svg className="ed-ring" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <circle cx="18" cy="18" r={RING_RADIUS} />
        <circle className="p" cx="18" cy="18" r={RING_RADIUS} strokeDasharray={`${filled * RING} ${RING}`} />
        {!checking && <path d={ready.blockers > 0 ? "M18 11.5v8M18 24h.01" : "m12.5 18.5 3.8 3.8 7.4-8.3"} />}
      </svg>
      <span className="tx">
        <b>{checking ? "Checking…" : ready.heading}</b>
        <small>{checking ? "Reading the draft" : detail || "Nothing left to look at"}</small>
      </span>
    </>
  );
  return (
    <section className={`ed-ready${checking ? " wait" : ""}`} style={{ "--c": checking ? "var(--dim)" : ready.tone } as CSSProperties} data-tile="editor-ready">
      {onOpen ? (
        <button type="button" className="ed-ready-h" data-tip="See the checks" onClick={onOpen}>
          {head}
          <svg className="go" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="m4.5 3 3 3-3 3" />
          </svg>
        </button>
      ) : (
        <div className="ed-ready-h">{head}</div>
      )}
      {statuses.length > 0 && (
        <div className="ed-steps" role="group" aria-label="Edit in passes">
          {statuses.map((status) => (
            <button
              key={status.id}
              type="button"
              className={status.left === 0 && status.state !== "on" ? "done" : status.state}
              aria-current={status.state === "on" ? "step" : undefined}
              aria-label={`${status.label}: ${status.left === 0 ? "nothing left" : `${status.left} left`}${status.state === "skipped" ? ", skipped" : ""}`}
              onClick={() => onPass(status.id)}
            >
              <b>{status.left === 0 ? <LineIcon name="check" size={13} /> : status.left}</b>
              <span>{status.short}</span>
            </button>
          ))}
        </div>
      )}
      {missing.length > 0 && (
        <div className="ed-ready-m" data-cloud="">
          <span>Still to add</span>
          {missing.map((item) => (
            <button key={item.id} type="button" onClick={() => onJump?.(item)}>
              + {item.label}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
