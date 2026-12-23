"use client";

import type { CSSProperties } from "react";
import { readinessOf, type Missing } from "../../lib/editor/readiness";
import type { EditorSession } from "./useEditorSession";

/**
 * Whether the document can go out, in one line: said the same way at the top of the Document and the Checks tab. `missing` are the
 * fields still to fill, each a jump to it; `onOpen` makes the line lead to what was found.
 */
export function ReadyLine({ session, missing = [], onJump, onOpen }: { session: EditorSession; missing?: Missing[]; onJump?: (item: Missing) => void; onOpen?: () => void }) {
  const ready = readinessOf(session.checks);
  // Until the first render settles the directive and link checks haven't run; "ready" would be a guess.
  const checking = session.rendered === null;
  const line = (
    <>
      <i aria-hidden="true" />
      <b>{checking ? "Checking…" : ready.heading}</b>
      {!checking && ready.detail && <span>{ready.detail}</span>}
    </>
  );
  return (
    <div className="ed-ready" style={{ "--c": checking ? "var(--dim)" : ready.tone } as CSSProperties} data-tile="editor-ready">
      {onOpen ? (
        <button type="button" className="ed-ready-l" data-tip="See the checks" onClick={onOpen}>
          {line}
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="m4.5 3 3 3-3 3" />
          </svg>
        </button>
      ) : (
        <div className="ed-ready-l">{line}</div>
      )}
      {missing.length > 0 && (
        <div className="ed-ready-m" data-cloud="">
          <span>Still to add</span>
          {missing.map((item) => (
            <button key={item.id} type="button" onClick={() => onJump?.(item)}>
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
