"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { login } from "../../../lib/auth/session";
import { endingSentence } from "../../../lib/editor/sessionClock";
import { Dialog } from "../../editor/Dialogs";
import type { useSessionGuard } from "./useSessionGuard";

export type SessionGuardState = ReturnType<typeof useSessionGuard>;

/** The quiet strip five minutes before the sign-in ends: one link renews it. `onUnreachable` says what to tell the owner when the server cannot be reached. */
export function SessionStrip({ guard, minutes, onUnreachable }: { guard: SessionGuardState; minutes: number; onUnreachable: () => void }) {
  const [renewing, setRenewing] = useState(false);

  const stay = async () => {
    setRenewing(true);
    const result = await guard.stay();
    setRenewing(false);
    if (result === "unreachable") onUnreachable();
  };

  return (
    <div className="ed-strip" role="status" data-tile="editor-session-strip">
      {endingSentence(minutes)}
      <button type="button" className="ed-strip-link" disabled={renewing} onClick={() => void stay()}>
        Stay signed in
      </button>
    </div>
  );
}

type SheetState = { kind: "idle" } | { kind: "checking" } | { kind: "wrong"; attemptsLeft: number } | { kind: "locked"; minutes: number } | { kind: "unreachable" };

/**
 * The sign-in sheet over whatever is open when the session ended. `kept` says what stays where it is
 * ("Your draft is kept: …"); `subject` and `action` word the messages and the button for that screen.
 */
export function SignInSheet({ guard, kept, subject, action }: { guard: SessionGuardState; kept: ReactNode; subject: string; action: string }) {
  const [passphrase, setPassphrase] = useState("");
  const [state, setState] = useState<SheetState>({ kind: "idle" });
  const [dismissed, setDismissed] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.kind === "wrong") field.current?.select();
  }, [state]);

  // Escape closes the sheet so the work can be copied out; the next refused request opens it again.
  if (dismissed) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!passphrase || state.kind === "checking") return;
    setState({ kind: "checking" });
    const result = await login(passphrase);
    if (result.kind === "signed-in") return guard.signedInAgain();
    if (result.kind === "wrong") setState({ kind: "wrong", attemptsLeft: result.attemptsLeft });
    else if (result.kind === "locked") setState({ kind: "locked", minutes: Math.ceil(result.retryAfterSecs / 60) });
    else setState({ kind: "unreachable" });
  };

  const locked = state.kind === "locked";
  return (
    <Dialog title="Sign in again" narrow onClose={() => setDismissed(true)}>
      <form className="ed-signin" data-tile="editor-session-sheet" onSubmit={(event) => void submit(event)}>
        <span className="ed-signin-kept">{kept}</span>
        <div className="k-fld">
          <label htmlFor="ed-signin-pass">Passphrase</label>
          <input
            id="ed-signin-pass"
            ref={field}
            className="k-inp"
            {...fieldProps("password", { autoComplete: "current-password", enterKeyHint: "go" })}
            type="password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
            disabled={locked}
            aria-invalid={state.kind === "wrong"}
          />
          {state.kind === "wrong" && (
            <span className="k-help warn" role="alert">
              Wrong passphrase. {state.attemptsLeft} left before a 15-minute lock.
            </span>
          )}
          {locked && (
            <span className="k-help warn" role="alert">
              Too many tries. Try again in {state.minutes} min. Your {subject} stays here.
            </span>
          )}
          {state.kind === "unreachable" && (
            <span className="k-help warn" role="alert">
              Couldn&rsquo;t reach the server. Your {subject} stays here; try again.
            </span>
          )}
        </div>
        <button type="submit" className="ed-sbtn p" disabled={locked || state.kind === "checking" || !passphrase}>
          {state.kind === "checking" ? "Checking…" : action}
        </button>
      </form>
    </Dialog>
  );
}
