"use client";

import Link from "next/link";
import { useEffect } from "react";
import { StatusFrame } from "../components/status/StatusFrame";
import { describeFailure } from "../lib/apiFailure";
import { reportBrowserError } from "../lib/errorBeacon";
import { pageTitle } from "../lib/pageTitle";
import { useServerRecovery } from "../lib/useServerRecovery";
import LineIcon from "../components/ui/LineIcon";

/**
 * Next's App Router error boundary: catches render errors anywhere under the root layout
 * instead of the framework's unstyled fallback. An unreachable API is a 503 (come back
 * later), anything else a 500.
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const failure = describeFailure(error);
  const unreachable = failure.kind === "unreachable";

  useServerRecovery(unreachable);

  useEffect(() => {
    document.title = pageTitle(unreachable ? "Unavailable" : "Something broke");
    console.error(error);
    // An unreachable API is the maintenance page's job, not a bug in this site.
    if (!unreachable) reportBrowserError(error, "render");
  }, [error, unreachable]);

  if (unreachable) {
    return (
      <StatusFrame
        fault="unavailable"
        tone="var(--grn)"
        live
        eyebrow="Maintenance"
        title="Back in a few minutes."
        lede="The site can't reach its server right now. Posts you've opened before still read offline."
        code="503"
        codeCaption="maintenance"
        actions={
          <>
            <button type="button" className="k-btn go" onClick={reset}>Try again</button>
            <a className="k-btn ghost" href="/feed.xml">feed.xml</a>
          </>
        }
      />
    );
  }

  return (
    <StatusFrame
      fault="broken"
      tone="var(--bad)"
      eyebrow="Server error"
      title="Something broke on our side."
      lede="Nothing you did. It's logged; try again, or come back in a few minutes."
      code="500"
      codeCaption="server error"
      reference={error.digest ? `ref ${error.digest}` : undefined}
      actions={
        <>
          <button type="button" className="k-btn go" onClick={reset}>Try again</button>
          <Link href="/status" className="k-btn">Site status →</Link>
          <Link href="/" className="k-btn ghost">Home</Link>
        </>
      }
    >
      {failure.kind === "status" && (
        <div className="st-term">
          <b><LineIcon name="close" size={13} /></b> {failure.request}
          <br />
          {failure.status}
        </div>
      )}
    </StatusFrame>
  );
}
