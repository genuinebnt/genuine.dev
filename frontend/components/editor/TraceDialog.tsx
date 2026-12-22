"use client";

import { useEffect, useState } from "react";
import { listExportedRuns, traceDirective, type ExportedRun } from "../../lib/agent/client";
import { formatDay } from "../../lib/dates";
import { Dialog } from "./Dialogs";
import type { EditorSession } from "./useEditorSession";

/**
 * "Recorded run" (board A13): the runs exported with "Export for a post", newest first. Picking one writes its `:::trace` block
 * where the cursor is; the block shows the run in the preview like it will on the site.
 */
export function TraceDialog({ session, onClose }: { session: EditorSession; onClose: () => void }) {
  const { editor, renderer } = session;
  const [runs, setRuns] = useState<ExportedRun[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    listExportedRuns().then(setRuns, () => setFailed(true));
  }, []);

  const insert = (run: ExportedRun) => {
    if (!editor) return;
    editor.chain().focus().insertContent(renderer.parse(traceDirective(run.hash, run.asked ?? "")).content ?? []).run();
    onClose();
  };

  return (
    <Dialog
      title="Recorded run"
      onClose={onClose}
      aside={<kbd className="cpe-esc">Esc</kbd>}
      footer={
        <button type="button" className="k-btn ghost" onClick={onClose}>
          Cancel
        </button>
      }
    >
      <p className="k-cap">Readers step through the run you pick: what was asked, each step, the tools it called and what it cost. Tool inputs and results, working notes and memory are not in the copy.</p>
      {failed && <span className="k-help err">The exported runs could not be loaded.</span>}
      {runs === null && !failed && <span className="k-cap">Loading</span>}
      {runs?.length === 0 && <span className="k-cap">Nothing exported yet. Open an answer in the assistant and choose &ldquo;Export for a post&rdquo;; it appears here.</span>}
      <div className="ed-trace-list">
        {runs?.map((run) => (
          <button key={run.hash} type="button" className="ed-trace-row" onClick={() => insert(run)}>
            <b>{run.asked || "Untitled run"}</b>
            <small>
              {run.steps} steps · exported {formatDay(run.created_at)}
            </small>
          </button>
        ))}
      </div>
    </Dialog>
  );
}
