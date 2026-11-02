"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "../../ui/useFocusTrap";
import { failureReason } from "../../../lib/admin/client";

export type DeployConfirmRequest = {
  title: string;
  body: string;
  confirmLabel: string;
  /** Pill beside the title, e.g. "3 commits". */
  pill?: string;
  danger?: boolean;
  /** Runs the action with the typed passphrase; throws when it is refused. */
  run: (passphrase: string) => Promise<void>;
};

/**
 * The board's confirm dialog (docs/redesign `Deploy`): says what will happen and asks for the passphrase again,
 * because shipping or rolling back changes production. Stays open with the reason when the server refuses.
 */
export function DeployConfirm({ request, onClose }: { request: DeployConfirmRequest; onClose: () => void }) {
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useFocusTrap(dialogRef);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
  }, [onClose]);

  async function confirm() {
    if (!passphrase || busy) return;
    setBusy(true);
    setError(null);
    try {
      await request.run(passphrase);
      onClose();
    } catch (err) {
      setError(failureReason(err, "That didn't go through. Try again."));
      setBusy(false);
    }
  }

  return createPortal(
    <div className="ed-scrim" onMouseDown={(event) => event.target === event.currentTarget && !busy && onClose()}>
      <div ref={dialogRef} className="ed-dialog narrow" role="alertdialog" aria-modal="true" aria-labelledby="dp-confirm-title" aria-describedby="dp-confirm-body">
        <div className="mh">
          <b id="dp-confirm-title">{request.title}</b>
          {request.pill && <span className="k-pill c k-st-draft" style={{ marginLeft: "auto" }}>{request.pill}</span>}
        </div>
        <div className="mb">
          <p id="dp-confirm-body" className="k-help" style={{ margin: 0 }}>{request.body}</p>
          <form
            className="k-fld"
            onSubmit={(event) => {
              event.preventDefault();
              void confirm();
            }}
          >
            <label htmlFor="dp-passphrase">Your passphrase</label>
            <input
              id="dp-passphrase"
              ref={inputRef}
              className="k-inp mono"
              type="password"
              autoComplete="current-password"
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
              aria-describedby="dp-passphrase-help"
              aria-invalid={error ? true : undefined}
            />
            <span className="k-help" id="dp-passphrase-help" role={error ? "alert" : undefined} style={error ? { color: "var(--bad)" } : undefined}>
              {error ?? "Asked again because this changes production."}
            </span>
          </form>
        </div>
        <div className="mf">
          <button type="button" className="k-btn sm" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`k-btn sm ${request.danger ? "bad" : "go"}`} onClick={() => void confirm()} disabled={!passphrase || busy}>
            {busy ? "Working…" : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
