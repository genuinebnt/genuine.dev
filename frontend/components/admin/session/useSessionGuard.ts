"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AUTH_REFUSED_EVENT, renewSession, sessionEnds, type RenewResult } from "../../../lib/auth/session";
import { sessionPhase, type SessionPhase } from "../../../lib/editor/sessionClock";

const CHECK_EVERY_MS = 15_000;

/**
 * Where the sign-in stands while the editor or any admin page is open (M355): quiet until five minutes
 * before it ends, `ending` for the strip, `ended` for the sign-in sheet. A refused request also ends it
 * (`authed` announces it with `auth-refused`), since the server may know something the clock does not
 * (a "Sign out everywhere", a skewed clock).
 */
export function useSessionGuard() {
  const [phase, setPhase] = useState<SessionPhase>({ kind: "open" });
  const [refused, setRefused] = useState(false);

  const knownEnd = useRef(sessionEnds());

  const check = useCallback(() => {
    const ends = sessionEnds();
    // A different end (renewed here, signed in again, or in another tab) is a session the server may accept again.
    if (ends !== knownEnd.current) {
      knownEnd.current = ends;
      setRefused(false);
    }
    setPhase(sessionPhase(ends, Date.now()));
  }, []);

  useEffect(() => {
    check();
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    // A new sign-in from this tab's renew, a sign-in, or another tab, moves the end.
    window.addEventListener("auth-change", check);
    window.addEventListener("storage", check);
    document.addEventListener("visibilitychange", check);
    const onRefused = () => setRefused(true);
    window.addEventListener(AUTH_REFUSED_EVENT, onRefused);
    return () => {
      window.removeEventListener(AUTH_REFUSED_EVENT, onRefused);
      window.clearInterval(timer);
      window.removeEventListener("auth-change", check);
      window.removeEventListener("storage", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [check]);

  /** "Stay signed in". */
  const stay = useCallback(async (): Promise<RenewResult> => {
    const result = await renewSession();
    if (result === "refused") setRefused(true);
    return result;
  }, []);

  /** A request came back 401: the sheet opens whatever the clock says. */
  const markRefused = useCallback(() => setRefused(true), []);

  /** Signed in again: the sheet closes. */
  const signedInAgain = useCallback(() => {
    setRefused(false);
    check();
  }, [check]);

  const ended = refused || phase.kind === "ended";
  return { phase: ended ? ({ kind: "ended" } as const) : phase, stay, markRefused, signedInAgain };
}
