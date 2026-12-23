"use client";

import { useSyncExternalStore } from "react";
import { hasSession } from "./session";

export type SessionState = "checking" | "signed-in" | "signed-out";

function subscribe(onChange: () => void) {
  window.addEventListener("auth-change", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("auth-change", onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * Whether this browser holds an admin session; follows login/logout in any tab. The server cannot know, so a page
 * it drew starts as `checking`: use this where "not yet known" and "signed out" must look different. A part drawn
 * later in the browser knows from its first render.
 */
export function useSessionState(): SessionState {
  return useSyncExternalStore(
    subscribe,
    () => (hasSession() ? "signed-in" : "signed-out"),
    () => "checking",
  );
}

export function useSignedIn(): boolean {
  return useSessionState() === "signed-in";
}
