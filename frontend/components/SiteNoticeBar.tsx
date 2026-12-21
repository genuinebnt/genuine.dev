"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { dismissalKey, isShowing, type PublicNotice } from "../lib/siteNotice";

const STORAGE_KEY = "site-notice-closed";

/**
 * The owner's notice (Settings → Site notice): a slim bar under the header that a reader can close, which comes back
 * only when the owner changes what it says. It leaves by itself at its end date, even in a page that was loaded earlier.
 */
export default function SiteNoticeBar({ notice }: { notice: PublicNotice | null }) {
  const path = usePathname();
  const [closed, setClosed] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!notice) return;
    setClosed(window.localStorage.getItem(STORAGE_KEY) === dismissalKey(notice));
    setNow(Date.now());
    if (notice.ends_at === null) return;
    const wait = Date.parse(notice.ends_at) - Date.now();
    // setTimeout cannot count past about 24 days; a longer wait is rechecked when the page is next opened.
    if (wait <= 0 || wait > 2 ** 31 - 1) return;
    const timer = window.setTimeout(() => setNow(Date.now()), wait + 50);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice || path.startsWith("/admin") || closed || (now !== null && !isShowing(notice, now))) return null;
  return (
    <div className={`site-notice ${notice.tone}`} role="status">
      <span>{notice.message}</span>
      <button
        type="button"
        aria-label="Close this notice"
        data-tip="Close"
        onClick={() => {
          window.localStorage.setItem(STORAGE_KEY, dismissalKey(notice));
          setClosed(true);
        }}
      >
        <svg viewBox="0 0 12 12" width="12" height="12" fill="none" aria-hidden="true">
          <path d="M3 3l6 6M9 3l-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}
