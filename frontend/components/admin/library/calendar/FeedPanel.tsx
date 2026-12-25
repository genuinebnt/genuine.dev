"use client";

import { copyText } from "../../../../lib/copyCheck";
import { useFloatingMenu } from "@/components/ui/useFloatingMenu";
import { useLeaveRef } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { adminCalendarFeed, adminNewCalendarFeed, failureReason } from "../../../../lib/admin/client";
import { showToast } from "../../../../lib/toast";
import ErrorNote from "../../../ui/ErrorNote";

/** As wide as the address needs to be recognised; a phone narrower than this gives it the window. */
const WIDTH = 340;

/** The same address with the scheme calendar apps recognise, so one tap opens the subscribe dialog. */
export const webcalOf = (url: string) => url.replace(/^https?:/, "webcal:");

/**
 * The private calendar feed (board 32, M331): a link a phone calendar subscribes to, showing what is live,
 * scheduled and due. Anyone with the link can read it; "New link" replaces it, and calendars on the old one stop updating.
 */
export default function FeedPanel() {
  const trigger = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const boxLeave = useLeaveRef(box);
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  }, []);
  const { placement } = useFloatingMenu({ open, triggerRef: trigger, menuRef: box, onClose: close, minWidth: WIDTH, measureKey: `${confirming}${error}` });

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
    if (await copyText(url)) showToast({ text: "Calendar link copied" });
    else setError("Copying was blocked. Select the link and copy it.");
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
    <>
      <button ref={trigger} type="button" className="c-link" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}>
        Subscribe ⌁
      </button>
      {open &&
        createPortal(
          <div
            ref={boxLeave}
            className={`k-menu c-feed-pop${placement?.flipped ? " up" : ""}`}
            role="dialog"
            aria-label="Calendar feed"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: WIDTH, visibility: placement ? "visible" : "hidden" }}
          >
            <span className="k-lab">Subscribe in your calendar</span>
            <input {...fieldProps("url")} className="k-inp mono" readOnly aria-label="Calendar feed address" value={url ? webcalOf(url) : "Making the link…"} onFocus={(e) => e.currentTarget.select()} />
            <div className="c-acts">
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
                <>
                  <button type="button" className="k-btn xs go" disabled={!url} onClick={() => void copy()}>
                    Copy link
                  </button>
                  {url && (
                    <a className="k-btn xs" href={webcalOf(url)}>
                      Open in Calendar
                    </a>
                  )}
                  <button type="button" className="k-btn xs bad" disabled={!url} onClick={() => setConfirming(true)}>
                    New link
                  </button>
                </>
              )}
            </div>
            <span className="c-note">
              {confirming
                ? "Calendars using the old link stop updating until you subscribe again."
                : "Scheduled, published and due dates. Private: anyone with the link can read it."}
            </span>
            {error && <ErrorNote>{error}</ErrorNote>}
          </div>,
          document.body,
        )}
    </>
  );
}
