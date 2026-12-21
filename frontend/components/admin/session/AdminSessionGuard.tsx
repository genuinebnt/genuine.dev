"use client";

import { showToast } from "../../../lib/toast";
import { SessionStrip, SignInSheet } from "./SessionParts";
import { useSessionGuard } from "./useSessionGuard";

/**
 * The editor's session guard (M355) for every other admin page: five minutes before the sign-in ends a strip under
 * the header offers "Stay signed in", and if it ends anyway a sign-in sheet opens over the page, so a half-filled
 * form or an unsaved Settings change is still there when the owner has signed in again.
 */
export function AdminSessionGuard() {
  const guard = useSessionGuard();
  return (
    <>
      {guard.phase.kind === "ending" && (
        <div className="ad-session-strip">
          <SessionStrip guard={guard} minutes={guard.phase.minutes} onUnreachable={() => showToast({ tone: "error", text: "Couldn't reach the server", detail: "Try again." })} />
        </div>
      )}
      {guard.phase.kind === "ended" && (
        <SignInSheet guard={guard} kept="Anything you have not saved on this page stays where it is." subject="changes" action="Sign in and carry on" />
      )}
    </>
  );
}
