"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { failureReason } from "../../lib/admin/client";
import { useLayer } from "../../hooks/useLayer";
import { Switch } from "./Switch";
import { Scrim } from "./Scrim";
import { useFocusTrap } from "./useFocusTrap";
import ErrorNote from "./ErrorNote";

interface ConfirmBase {
  title: string;
  body?: string;
  /** Button that goes ahead; name the action ("Delete"), not "OK". */
  confirmLabel: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
  /** The button that stays put; name what you keep doing ("Keep editing") when "Cancel" would be vague. */
  cancelLabel?: string;
  /** A third button for looking first ("Compare"): it closes the question as a no and then runs. */
  look?: { label: string; run: () => void };
  /** Shown beside the title, e.g. "3 commits". */
  pill?: string;
  /** One switch the answer carries; the text and the confirm button say what happens while it is off. */
  option?: { label: string; on: boolean; confirmLabelOff: string; bodyOff: string; onChange: (on: boolean) => void };
}

/**
 * How hard the dialog makes it to say yes (board 27, M222): `plain` is a button; `name` asks for the thing's name to
 * be typed; `passphrase` asks for the owner's passphrase again and runs the action with it, staying open with the
 * server's reason when it is refused.
 */
export type ConfirmRequest = ConfirmBase &
  (
    | { strength?: "plain" }
    | { strength: "name"; typeName: string }
    | { strength: "passphrase"; run: (passphrase: string) => Promise<void> }
  );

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

  const ask = useCallback<Ask>(
    (request) =>
      new Promise((settle) =>
        setPending((current) => {
          // The question this one takes the place of was never answered: whoever asked it must not wait for ever.
          current?.settle(false);
          return { request, settle };
        }),
      ),
    [],
  );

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
  const proofRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [proof, setProof] = useState("");
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [optionOn, setOptionOn] = useState(request.option?.on ?? true);
  useFocusTrap(dialogRef);
  useLayer(true, () => onAnswer(false));

  const strength = request.strength ?? "plain";
  const ready = request.strength === "name" ? proof === request.typeName : request.strength === "passphrase" ? proof.length > 0 : true;

  async function confirm() {
    if (!ready || busy) return;
    if (request.strength !== "passphrase") return onAnswer(true);
    setBusy(true);
    setRefusal(null);
    try {
      await request.run(proof);
      onAnswer(true);
    } catch (failure) {
      setRefusal(failureReason(failure, "That didn't go through. Try again."));
      setBusy(false);
    }
  }

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // A typed proof takes focus so the owner can answer at once; otherwise Cancel does, because Enter must never
    // confirm a destructive action by accident.
    (proofRef.current ?? cancelRef.current)?.focus();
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
    <Scrim ref={leaveMotion} onClose={() => !busy && onAnswer(false)}>
      <div ref={dialogRef} className="ed-dialog narrow" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={request.body ? "confirm-body" : undefined}>
        <div className="mh">
          <b id="confirm-title">{request.title}</b>
          {request.pill && <span className="k-pill c k-st-draft" style={{ marginLeft: "auto" }}>{request.pill}</span>}
        </div>
        {(request.body || request.option || strength !== "plain") && (
          <div className="mb">
            {request.body && (
              <p id="confirm-body" className="k-help" style={{ margin: 0 }}>
                {request.option && !optionOn ? request.option.bodyOff : request.body}
              </p>
            )}
            {request.option && (
              <Switch
                on={optionOn}
                onChange={(on) => {
                  setOptionOn(on);
                  request.option?.onChange(on);
                }}
              >
                {request.option.label}
              </Switch>
            )}
            {strength !== "plain" && (
              <form
                className="k-fld"
                onSubmit={(event) => {
                  event.preventDefault();
                  void confirm();
                }}
              >
                <label htmlFor="confirm-proof">{request.strength === "name" ? `Type ${request.typeName} to confirm` : "Your passphrase"}</label>
                <input {...fieldProps("secret", { autoComplete: request.strength === "passphrase" ? "current-password" : "off" })}
                  id="confirm-proof"
                  ref={proofRef}
                  className={`k-inp mono${refusal ? " err" : ""}`}
                  type={request.strength === "passphrase" ? "password" : "text"}
                  value={proof}
                  placeholder={request.strength === "name" ? request.typeName : undefined}
                  onChange={(event) => setProof(event.target.value)}
                  aria-invalid={refusal ? true : undefined}
                  aria-describedby="confirm-proof-help"
                />
                {refusal ? (
                  <ErrorNote id="confirm-proof-help">{refusal}</ErrorNote>
                ) : (
                  <span className="k-help" id="confirm-proof-help">
                    {request.strength === "passphrase" ? "Asked again because this changes production." : "This can't be undone."}
                  </span>
                )}
              </form>
            )}
          </div>
        )}
        <div className="mf">
          {request.look && (
            <button
              type="button"
              className="k-btn sm look"
              disabled={busy}
              onClick={() => {
                onAnswer(false);
                request.look?.run();
              }}
            >
              {request.look.label}
            </button>
          )}
          <button ref={cancelRef} type="button" className="k-btn sm" onClick={() => onAnswer(false)} disabled={busy}>
            {request.cancelLabel ?? "Cancel"}
          </button>
          <button type="button" className={`k-btn sm ${request.danger ? "bad" : "go"}`} onClick={() => void confirm()} disabled={!ready || busy}>
            {busy ? "Working…" : request.option && !optionOn ? request.option.confirmLabelOff : request.confirmLabel}
          </button>
        </div>
      </div>
    </Scrim>,
    document.body,
  );
}
