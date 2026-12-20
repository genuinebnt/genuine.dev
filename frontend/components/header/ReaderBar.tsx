"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { OPEN_CONTENTS_EVENT } from "../../lib/navigation";
import { minutesLeft } from "../../lib/postOutline";

/** True when the reader came here from another page of this site, so Back can return there. */
function cameFromThisSite(): boolean {
  try {
    return document.referrer !== "" && new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * The phone header on a reading page (Mobile board): back, how far in and the minutes
 * left (a tap opens the contents), and share. The progress line under the header stays.
 */
export function ReaderBar({
  progress,
  minutes,
  title,
  backHref,
}: {
  progress: number;
  minutes?: number;
  title?: string;
  backHref: string;
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const percent = Math.round(progress);
  const status = `${percent}% read${minutes ? `, ${minutesLeft(minutes, progress)} min left` : ""}`;

  const back = () => {
    if (cameFromThisSite() && window.history.length > 1) router.back();
    else router.push(backHref);
  };

  const share = async () => {
    const url = window.location.href.split("#")[0];
    if (navigator.share) {
      // A dismissed share sheet rejects; there is nothing to recover.
      await navigator.share({ title, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="hd-rd">
      <button className="hd-ib" type="button" onClick={back} aria-label="Back">
        ←
      </button>
      <button className="hd-rd-at" type="button" aria-label={`Contents, ${status}`} aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event(OPEN_CONTENTS_EVENT))}>
        <span className="cap">
          {copied ? "Link copied" : `${percent}%${minutes ? ` · ${minutesLeft(minutes, progress)} min left` : ""}`}
        </span>
      </button>
      <button className="hd-ib" type="button" onClick={share} aria-label="Share">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M8 2.5v8M5 5.5l3-3 3 3M3 9.5v3a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3" />
        </svg>
      </button>
    </div>
  );
}
