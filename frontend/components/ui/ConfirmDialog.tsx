"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "./useFocusTrap";

export interface ConfirmRequest {
  title: string;
  body?: string;
  /** Button that goes ahead; name the action ("Delete"), not "OK". */
  confirmLabel: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
  /** The button that stays put; name what you keep doing ("Keep editing") when "Cancel" would be vague. */
  cancelLabel?: string;
}

type Ask = (request: ConfirmRequest) => Promise<boolean>;

const ConfirmContext = createContext<Ask | null>(null);

/** Replaces `window.confirm`: `const confirm = useConfirm(); if (!(await confirm({...}))) return;` */
export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext);
  if (!ask) throw new Error("useConfirm needs a <ConfirmProvider> above it");
  return ask;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<{ request: ConfirmRequest; settle: (answer: boolean) => void } | null>(null);

  const ask = useCallback<Ask>((request) => new Promise((settle) => setPending({ request, settle })), []);

  const answer = useCallback((value: boolean) => {
    setPending((current) => {
      current?.settle(value);
      return null;
    });
  }, []);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending && <ConfirmDialog request={pending.request} onAnswer={answer} />}
    </ConfirmContext.Provider>
  );
}

function ConfirmDialog({ request, onAnswer }: { request: ConfirmRequest; onAnswer: (answer: boolean) => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // Cancel takes focus: Enter must never confirm a destructive action by accident.
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onAnswer(false);
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      before?.focus?.();
    };
  }, [onAnswer]);

  return createPortal(
    <div className="ed-scrim" onMouseDown={(event) => event.target === event.currentTarget && onAnswer(false)}>
      <div ref={dialogRef} className="ed-dialog narrow" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={request.body ? "confirm-body" : undefined}>
        <div className="mh">
          <b id="confirm-title">{request.title}</b>
        </div>
        {request.body && (
          <div className="mb">
            <p id="confirm-body" className="k-help" style={{ margin: 0 }}>
              {request.body}
            </p>
          </div>
        )}
        <div className="mf">
          <button ref={cancelRef} type="button" className="k-btn sm" onClick={() => onAnswer(false)}>
            {request.cancelLabel ?? "Cancel"}
          </button>
          <button type="button" className={`k-btn sm ${request.danger ? "bad" : "go"}`} onClick={() => onAnswer(true)}>
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
