"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment } from "react";
import type { Crumb } from "../../lib/breadcrumbs";
import { OPEN_READING_MENU_EVENT, OPEN_READING_SETTINGS_EVENT } from "../../lib/navigation";
import { toggleSaved, useSavedPosts } from "../../lib/savedPosts";
import { writeReadingPrefs } from "../../lib/siteExtras";
import { hasPageBehind } from "../../lib/visitTrail";
import { useReadingPrefs } from "../post/useReadingPrefs";
import IconButton from "../ui/IconButton";

/** True when a full page load from another page of this site brought the reader here: the trail starts at this load. */
function loadedFromThisSite(): boolean {
  try {
    return document.referrer !== "" && new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * The phone header on a reading page (Refresh board 55): back, where the article belongs, save, how the text looks, and everything
 * else. It is out of the way while reading and comes with the bar under the thumb (`PhoneReader`), on a tap or a scroll up.
 */
export function ReaderBar({ crumbs, backHref, saves }: { crumbs: Crumb[]; backHref: string; /** The post the bookmark is for; a wiki page has none. */ saves: string | null }) {
  const router = useRouter();
  const saved = useSavedPosts();
  const focused = useReadingPrefs().focusMode;
  const isSaved = saves !== null && saved.has(saves);

  const back = () => {
    if (hasPageBehind() || (loadedFromThisSite() && window.history.length > 1)) router.back();
    else router.push(backHref);
  };

  return (
    <div className="hd-rd">
      <IconButton label="Back" onClick={back}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m14.5 5-7 7 7 7" />
        </svg>
      </IconButton>
      {focused ? (
        <div className="hd-rd-at">
          <button className="k-btn" type="button" onClick={() => writeReadingPrefs({ focusMode: false })}>
            Leave focus
          </button>
        </div>
      ) : (
        <nav className="hd-rd-at" aria-label="Breadcrumb">
          {crumbs.map((crumb, at) => (
            <Fragment key={crumb.href}>
              {at > 0 && <i aria-hidden="true">/</i>}
              <Link href={crumb.href}>{crumb.label}</Link>
            </Fragment>
          ))}
        </nav>
      )}
      {saves && (
        <IconButton label={isSaved ? "Remove from saved" : "Save for later"} className={isSaved ? "saved" : undefined} onClick={() => toggleSaved(saves)}>
          <svg viewBox="0 0 24 24" fill={isSaved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 4h10v16l-5-4-5 4z" />
          </svg>
        </IconButton>
      )}
      <IconButton label="Text and page" onClick={() => window.dispatchEvent(new Event(OPEN_READING_SETTINGS_EVENT))}>
        <span className="hd-rd-aa" aria-hidden="true">
          <small>A</small>A
        </span>
      </IconButton>
      <IconButton label="More" onClick={() => window.dispatchEvent(new Event(OPEN_READING_MENU_EVENT))}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="12" r="1.9" />
          <circle cx="12" cy="12" r="1.9" />
          <circle cx="19" cy="12" r="1.9" />
        </svg>
      </IconButton>
    </div>
  );
}
