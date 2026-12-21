"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { OPEN_CONTENTS_EVENT } from "../../lib/navigation";
import type { Heading } from "../../lib/api";
import { minutesLeft } from "../../lib/postOutline";
import { READ_PERCENT } from "../../lib/readHistory";
import { useCurrentSection } from "../../lib/useReadingPosition";
import { useSignedIn } from "../../lib/auth/useSignedIn";
import AssistantButtons from "../admin/assistant/AssistantButtons";
import IconButton from "../ui/IconButton";

/** True when the reader came here from another page of this site, so Back can return there. */
function cameFromThisSite(): boolean {
  try {
    return document.referrer !== "" && new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * The phone header on a reading page (Refresh board 5): back, the section the reader is in with its place in the
 * outline (a tap opens the contents), and share. Scrolling down slides the bar away and the progress line stays.
 */
export function ReaderBar({
  progress,
  minutes,
  headings,
  title,
  backHref,
}: {
  progress: number;
  minutes?: number;
  headings: Heading[];
  title?: string;
  backHref: string;
}) {
  const router = useRouter();
  const signedIn = useSignedIn();
  const [copied, setCopied] = useState(false);
  const percent = Math.round(progress);
  const left = minutes ? `${minutesLeft(minutes, progress)} min left` : null;
  const status = `${percent}% read${left ? `, ${left}` : ""}`;
  const section = useCurrentSection(headings);
  const where = headings.length > 0 ? { name: headings[section]?.text ?? "Contents", place: section < 0 ? `${headings.length} sections` : `${section + 1}/${headings.length}` } : null;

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
      <IconButton label="Back" onClick={back}>
        ←
      </IconButton>
      <button className="hd-rd-at" type="button" aria-label={`Contents, ${status}`} aria-haspopup="dialog" onClick={() => window.dispatchEvent(new Event(OPEN_CONTENTS_EVENT))}>
        {copied ? (
          <span className="cap">Link copied</span>
        ) : where ? (
          <span className="toc">
            <i aria-hidden="true">☰</i>
            <u>{where.name}</u>
            <span>· {where.place}</span>
          </span>
        ) : (
          <span className="cap">{percent >= READ_PERCENT ? "Finished" : `${percent}%${left ? ` · ${left}` : ""}`}</span>
        )}
      </button>
      {signedIn && <AssistantButtons tray={false} />}
      <IconButton label="Share" onClick={share}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M8 2.5v8M5 5.5l3-3 3 3M3 9.5v3a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3" />
        </svg>
      </IconButton>
    </div>
  );
}
