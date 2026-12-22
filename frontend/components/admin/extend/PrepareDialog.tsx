"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { useLayer } from "../../../hooks/useLayer";
import { issueUrl, type Prepared } from "../../../lib/admin/extend";
import { showToast } from "../../../lib/toast";
import { useFocusTrap } from "../../ui/useFocusTrap";

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast({ text: `${what} copied` });
  } catch {
    showToast({ text: `Couldn't copy the ${what.toLowerCase()}`, detail: "Select it by hand instead." });
  }
}

/**
 * Prepare a pull request (board A8, rung 7): three ways to hand a finished brief to a developer. Nothing is built or pushed
 * from here; the final button stays the owner's (plan §58.2).
 */
export function PrepareDialog({ prepared, repository, onClose }: { prepared: Prepared; repository: string | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef);
  useLayer(true, onClose);
  const issue = issueUrl(repository, prepared);

  return createPortal(
    <div ref={leaveMotion} className="ed-scrim" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialogRef} className="ab-dlg" role="dialog" aria-modal="true" aria-label="Prepare a pull request" style={{ width: "min(520px, calc(100vw - 32px))" }}>
        <header>Prepare a pull request</header>
        <div className="ab-bd">
          <span>The brief is complete. Nothing is built or pushed from here. Pick how to hand it over:</span>
          <div className="ab-list">
            <div>
              <span className="ab-chip a">1</span>
              <span>Copy the brief</span>
              <button type="button" className="ab-btn sm r" onClick={() => void copy(prepared.markdown, "Brief")}>
                Copy
              </button>
            </div>
            <div>
              <span className="ab-chip">2</span>
              <span>{issue ? "Open a prefilled GitHub issue" : "Open a prefilled GitHub issue (no repository connected)"}</span>
              <button type="button" className="ab-btn sm r" disabled={!issue} onClick={() => issue && window.open(issue, "_blank", "noopener")}>
                Open
              </button>
            </div>
            <div>
              <span className="ab-chip">3</span>
              <span>
                Start from a branch <span className="ab-m">{prepared.branch}</span>
              </span>
              <button type="button" className="ab-btn sm r" onClick={() => void copy(prepared.branch, "Branch name")}>
                Copy
              </button>
            </div>
          </div>
          <span className="ab-m">Prepare only: the final button stays yours. An agent-opened pull request would be a later switch.</span>
        </div>
        <footer>
          <button type="button" className="ab-btn ghost sm" onClick={onClose}>
            Close
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
