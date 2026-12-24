"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { StatusCentre } from "../status/StatusCentre";

/** The graph's API didn't answer. Distinct from an empty graph: retrying re-runs the server fetch. */
export default function GraphUnavailable() {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();
  return (
    <StatusCentre fault="broken" tone="var(--warn)" title="The graph didn’t load.">
      <p>Your pages are fine; the request for how they connect failed. Try again in a moment.</p>
      <div className="st-row">
        <button type="button" className="k-btn go" disabled={retrying} onClick={() => startRetry(() => router.refresh())}>
          {retrying ? "Trying…" : "Try again"}
        </button>
      </div>
    </StatusCentre>
  );
}
