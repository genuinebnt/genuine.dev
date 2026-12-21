"use client";

import type { CSSProperties } from "react";
import type { Check, CheckArea } from "../../lib/editor/checks";
import { reportCounts, reportOrder } from "../../lib/editor/report";
import type { EditorSession } from "./useEditorSession";

const AREA_LABEL: Record<CheckArea, string> = {
  basics: "basics",
  seo: "search and share",
  structure: "structure",
  links: "links",
  media: "images",
  prose: "prose",
  claims: "claims",
  directives: "directives",
  code: "code",
};

const DOT: Record<Check["severity"], string> = { error: "b", warning: "w", note: "i" };

/**
 * The review report (Agent board, "Before you publish"): every check at once, worst first, each with the part of the
 * post it is about and a button that takes you to it or fixes it. It reads the same checks as the Checks tab and the
 * publish dialog, so nothing runs that was not already there; nothing here edits the post.
 */
export function ReportCard({
  session,
  onAction,
  onPublish,
  onClose,
}: {
  session: EditorSession;
  onAction: (check: Check) => void;
  onPublish: () => void;
  onClose: () => void;
}) {
  const { checks, stats } = session;
  const ordered = reportOrder(checks);
  const counts = reportCounts(checks);

  return (
    <div className="ag-cardx" role="group" aria-label="Review before publish">
      <div className="ph">
        <span>✦ Before you publish</span>
        <span className="sp" />
        <span className="cap">{stats.words.toLocaleString("en-US")} words · {stats.readingMinutes} min</span>
      </div>
      {ordered.length === 0 ? (
        <p className="sub">Nothing to fix: the basics, links, images, headings and directives all check out.</p>
      ) : (
        <div className="ag-tbl">
          {ordered.map((check) => (
            <div key={check.id} className="ag-ln">
              <span className={`ag-sv ${DOT[check.severity]}`} aria-hidden="true" />
              <span>
                <b>{check.title}</b>
                <small>
                  {AREA_LABEL[check.area]} · {check.detail}
                </small>
              </span>
              {check.action && (
                <button type="button" className={check.action.ai ? "ai" : undefined} onClick={() => onAction(check)}>
                  {check.action.label}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="k-ai-acts">
        <button type="button" className="go" onClick={onPublish}>
          Open the publish dialog
        </button>
        <button type="button" onClick={onClose}>
          Close
        </button>
        <span className="ag-cnt" style={{ alignSelf: "center" } as CSSProperties}>
          {counts.error} error{counts.error === 1 ? "" : "s"} · {counts.warning} warning{counts.warning === 1 ? "" : "s"} · {counts.note} note{counts.note === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  );
}
