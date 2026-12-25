"use client";

import { keptSentence } from "../../lib/editor/sessionClock";
import { SessionStrip, SignInSheet } from "../admin/session/SessionParts";
import type { EditorSession } from "./useEditorSession";

/**
 * The session never eats a draft (M355). Five minutes before the sign-in ends a quiet strip offers
 * "Stay signed in"; if it ends anyway, a sheet over the editor asks for the passphrase and the draft
 * stays exactly where it is. Nothing here navigates. Other admin pages have the same guard in `AdminSessionGuard`.
 */
export function SessionGuard({ session }: { session: EditorSession }) {
  const { guard, notify, stats, lastSavedAt } = session;
  return (
    <>
      {guard.phase.kind === "ending" && (
        <div className="ed-banner">
          <SessionStrip
            guard={guard}
            minutes={guard.phase.minutes}
            onUnreachable={() => notify({ icon: "alert", tone: "var(--bad)", text: "Couldn't reach the server", detail: "Your draft is safe here. Try again." })}
          />
        </div>
      )}
      {guard.phase.kind === "ended" && (
        <SignInSheet guard={guard} kept={keptSentence(stats.words, lastSavedAt)} subject="draft" action="Sign in and keep editing" />
      )}
    </>
  );
}
