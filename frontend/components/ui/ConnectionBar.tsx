"use client";

import { useEffect, useSyncExternalStore } from "react";
import { RECOVERY_POLL_MS } from "../../lib/useServerRecovery";
import {
  isConnectionDown,
  markConnectionDown,
  markConnectionUp,
  probeServer,
  subscribeConnection,
} from "../../lib/connection";

/** A bar across the top of the admin when the server can't be reached. It clears itself when the server answers. */
export default function ConnectionBar({ writing }: { /** A draft is open, so what matters is where its words are. */ writing: boolean }) {
  const down = useSyncExternalStore(subscribeConnection, isConnectionDown, () => false);

  useEffect(() => {
    window.addEventListener("offline", markConnectionDown);
    window.addEventListener("online", markConnectionUp);
    return () => {
      window.removeEventListener("offline", markConnectionDown);
      window.removeEventListener("online", markConnectionUp);
    };
  }, []);

  useEffect(() => {
    if (!down) return;
    const timer = window.setInterval(async () => {
      if (await probeServer()) markConnectionUp();
    }, RECOVERY_POLL_MS);
    return () => window.clearInterval(timer);
  }, [down]);

  if (!down) return null;
  return (
    <div className="k-conn" role="alert">
      <span>
        Can&apos;t reach the server. {writing ? "Your draft stays in this browser; saving resumes when it's back." : "This page may be out of date until it's back."}
      </span>
      <button
        type="button"
        className="k-btn sm"
        onClick={async () => ((await probeServer()) ? markConnectionUp() : markConnectionDown())}
      >
        Try again
      </button>
    </div>
  );
}
