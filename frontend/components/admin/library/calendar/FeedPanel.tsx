"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState } from "react";
import { adminCalendarFeed, adminNewCalendarFeed, failureReason } from "../../../../lib/admin/client";
import { showToast } from "../../../../lib/toast";

/** The same address with the scheme calendar apps recognise, so one tap opens the subscribe dialog. */
export const webcalOf = (url: string) => url.replace(/^https?:/, "webcal:");

/**
 * The private calendar feed (board 32, M331): a link a phone calendar subscribes to, showing what is live,
 * scheduled and due. Anyone with the link can read it; "New link" replaces it, and calendars on the old one stop updating.
 */
export default function FeedPanel() {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event.target instanceof Node && !box.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    setConfirming(false);
    if (next && url === null) {
      adminCalendarFeed().then(
        (feed) => setUrl(feed.url),
        (e) => setError(failureReason(e, "The calendar link couldn't be made.")),
      );
    }
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      showToast({ text: "Calendar link copied" });
    } catch {
      setError("Copying was blocked. Select the link and copy it.");
    }
  }

  async function replace() {
    setConfirming(false);
    try {
      setUrl((await adminNewCalendarFeed()).url);
      setError(null);
      showToast({ text: "New calendar link made. The old one no longer works." });
    } catch (e) {
      setError(failureReason(e, "The link wasn't replaced."));
    }
  }

  return (
    <div ref={box} className="c-feed">
      <button type="button" className="c-link" aria-expanded={open} onClick={toggle}>
        Subscribe ⌁
      </button>
      {open && (
        <div ref={leaveMotion} className="c-feed-pop" role="dialog" aria-label="Calendar feed">
          <span className="k-lab">Subscribe in your calendar</span>
          <input {...fieldProps("url")} className="k-inp mono" readOnly aria-label="Calendar feed address" value={url ? webcalOf(url) : "Making the link…"} onFocus={(e) => e.currentTarget.select()} />
          <div className="c-acts">
            <button type="button" className="k-btn xs go" disabled={!url} onClick={() => void copy()}>
              Copy link
            </button>
            {url && (
              <a className="k-btn xs" href={webcalOf(url)}>
                Open in Calendar
              </a>
            )}
            {confirming ? (
              <>
                <button type="button" className="k-btn xs bad" onClick={() => void replace()}>
                  Replace it
                </button>
                <button type="button" className="k-btn xs ghost" onClick={() => setConfirming(false)}>
                  Keep it
                </button>
              </>
            ) : (
              <button type="button" className="k-btn xs bad" disabled={!url} onClick={() => setConfirming(true)}>
                New link
              </button>
            )}
          </div>
          <span className="c-note">
            {confirming
              ? "Calendars using the old link stop updating until you subscribe again."
              : "Scheduled, published and due dates. Private: anyone with the link can read it."}
          </span>
          {error && <span className="lb-err" role="alert">{error}</span>}
        </div>
      )}
    </div>
  );
}
