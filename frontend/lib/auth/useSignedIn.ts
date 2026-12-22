"use client";

import { useEffect, useState } from "react";
import { hasSession } from "./session";

export type SessionState = "checking" | "signed-in" | "signed-out";

/**
 * Whether this browser holds an admin session; follows login/logout in any tab. The server cannot know, so the
 * first render is `checking`: use this where "not yet known" and "signed out" must look different.
 */
export function useSessionState(): SessionState {
  const [session, setSession] = useState<SessionState>("checking");
  useEffect(() => {
    const sync = () => setSession(hasSession() ? "signed-in" : "signed-out");
    sync();
    window.addEventListener("auth-change", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("auth-change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return session;
}

export function useSignedIn(): boolean {
  return useSessionState() === "signed-in";
}
