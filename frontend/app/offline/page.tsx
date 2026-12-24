"use client";

import { pageTitle } from "@/lib/pageTitle";
import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusFrame } from "../../components/status/StatusFrame";
import { listSavedPosts, type SavedPage } from "../../lib/offlinePages";
import { readSlugs } from "../../lib/readHistory";
import FillBar from "../../components/ui/FillBar";

/** Shown by the service worker when a navigation fails and nothing is cached. */
export default function OfflinePage() {
  const [saved, setSaved] = useState<SavedPage[]>([]);
  const [read, setRead] = useState<Set<string>>(new Set());

  useEffect(() => {
    document.title = pageTitle("Offline");
    setRead(readSlugs());
    listSavedPosts().then(setSaved).catch(() => undefined);
  }, []);

  return (
    <StatusFrame
      fault="offline"
      tone="var(--fnc)"
      eyebrow="No network"
      title="You're offline."
      lede={saved.length > 0 ? "These are saved on this device:" : "Nothing is saved on this device yet. Posts you open while online are kept for later."}
      code="⌁"
      codeCaption="no network"
      actions={
        saved.length === 0 ? (
          <>
            <button type="button" className="k-btn go" onClick={() => window.location.reload()}>Try again</button>
            <Link href="/" className="k-btn">Home</Link>
          </>
        ) : undefined
      }
    >
      {saved.length > 0 && (
        <div className="st-links">
          {saved.map((page) => {
            const finished = read.has(page.href.replace("/writing/", ""));
            return (
              <Link key={page.href} href={page.href} className="ly-it" style={{ "--c": finished ? "var(--fnc)" : "var(--grn)" } as React.CSSProperties}>
                <div className="ly-itt">
                  <h5>{page.title}</h5>
                  <span>{finished ? "read" : "saved"}</span>
                </div>
                <FillBar fraction={finished ? 1 : 0} />
              </Link>
            );
          })}
        </div>
      )}
    </StatusFrame>
  );
}
