"use client";

import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState } from "react";
import { login } from "../../lib/auth/session";
import { endingSentence, keptSentence } from "../../lib/editor/sessionClock";
import { Dialog } from "./Dialogs";
import type { EditorSession } from "./useEditorSession";

/**
 * The session never eats a draft (M355). Five minutes before the sign-in ends a quiet strip offers
 * "Stay signed in"; if it ends anyway, a sheet over the editor asks for the passphrase and the draft
 * stays exactly where it is. Nothing here navigates.
 */
export function SessionGuard({ session }: { session: EditorSession }) {
  const { guard } = session;
  return (
    <>
      {guard.phase.kind === "ending" && <SessionStrip session={session} minutes={guard.phase.minutes} />}
      {guard.phase.kind === "ended" && <SignInSheet session={session} />}
    </>
  );
}

function SessionStrip({ session, minutes }: { session: EditorSession; minutes: number }) {
  const { guard, notify } = session;
  const [renewing, setRenewing] = useState(false);

  const stay = async () => {
    setRenewing(true);
    const result = await guard.stay();
    setRenewing(false);
    if (result === "unreachable") notify({ icon: "!", tone: "var(--bad)", text: "Couldn't reach the server", detail: "Your draft is safe here. Try again." });
  };

  return (
    <div className="ed-banner" data-tile="editor-session-strip">
      <div className="ed-strip" role="status">
        {endingSentence(minutes)}
        <button type="button" className="ed-strip-link" disabled={renewing} onClick={() => void stay()}>
          Stay signed in
        </button>
      </div>
    </div>
  );
}

type SheetState = { kind: "idle" } | { kind: "checking" } | { kind: "wrong"; attemptsLeft: number } | { kind: "locked"; minutes: number } | { kind: "unreachable" };

function SignInSheet({ session }: { session: EditorSession }) {
  const { guard, stats, lastSavedAt } = session;
  const [passphrase, setPassphrase] = useState("");
  const [state, setState] = useState<SheetState>({ kind: "idle" });
  const [dismissed, setDismissed] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.kind === "wrong") field.current?.select();
  }, [state]);

  // Escape closes the sheet so the draft can be copied out; the next refused save opens it again.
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
        <span className="ed-signin-kept">{keptSentence(stats.words, lastSavedAt)}</span>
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
              Too many tries. Try again in {state.minutes} min. Your draft stays here.
            </span>
          )}
          {state.kind === "unreachable" && (
            <span className="k-help warn" role="alert">
              Couldn&rsquo;t reach the server. Your draft stays here; try again.
            </span>
          )}
        </div>
        <button type="submit" className="ed-sbtn p" disabled={locked || state.kind === "checking" || !passphrase}>
          {state.kind === "checking" ? "Checking…" : "Sign in and keep editing"}
        </button>
      </form>
    </Dialog>
  );
}
