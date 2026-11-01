"use client";

import { useEffect, useState } from "react";
import { LikeButton } from "./Like";

/** The bar under the article: like, copy the link, and the system share sheet where there is one. */
export function PostEndbar({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => setCanShare(typeof navigator.share === "function"), []);

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href.split("#")[0]);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="endbar">
      <LikeButton />
      <span className="endbar-sp" />
      <button className="k-btn" type="button" onClick={copyLink}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.5 2.5 0 0 1 3.5 3.5l-1 1M9 11.5l-1 1A2.5 2.5 0 0 1 4.5 9l1-1" />
        </svg>
        {copied ? "✓ Copied" : "Copy link"}
      </button>
      {canShare && (
        <button
          className="k-btn"
          type="button"
          onClick={() => navigator.share({ title, url: window.location.href.split("#")[0] }).catch(() => {})}
        >
          Share
        </button>
      )}
    </div>
  );
}
