"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const SUGGESTIONS = [
  { icon: "⌂", title: "Home", sub: "start over from the top", href: "/" },
  { icon: "✎", title: "Articles", sub: "cached posts stay readable offline", href: "/blog" },
  { icon: "⊞", title: "Projects", sub: "case studies and write-ups", href: "/projects" },
];

/** Shown by the service worker when a navigation fails and nothing is cached.
 *  Mirrors `not-found.tsx`'s visual language (glyph mark, link cards) rather
 *  than a lone oversized word — the previous version set "offline" at the
 *  same 72px mono size 404/500 use for a 3-digit code, which stretched an
 *  8-letter word into an ungainly wordmark instead of a mark. */
export default function OfflinePage() {
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    document.title = "Offline — genuine.dev";
  }, []);

  function retry() {
    setRetrying(true);
    window.location.reload();
  }

  return (
    <div className="e404-shell">
      <div className="e404-inner">
        <div className="e404-code e404-code-glyph">
          <span>⊘</span>
        </div>
        <div className="e404-title">No connection.</div>
        <p className="e404-lead">
          You&rsquo;re offline and this page isn&rsquo;t cached yet. Pages you&rsquo;ve already
          visited stay readable below — reconnect and retry when you&rsquo;re back.
        </p>
        <div className="e404-divider" />
        <div className="e404-label">available offline</div>
        <div className="e404-links">
          {SUGGESTIONS.map((s) => (
            <Link key={s.href} href={s.href} className="e404-link">
              <span className="ell-glyph" aria-hidden>{s.icon}</span>
              <div>
                <div className="ell-title">{s.title}</div>
                <div style={{ fontSize: "11px", color: "var(--faint)" }}>{s.sub}</div>
              </div>
            </Link>
          ))}
        </div>
        <button type="button" className="e404-search" onClick={retry} style={{ cursor: "pointer", border: "none", width: "100%" }}>
          <span className="e404-search-ic">↻</span>
          <span>{retrying ? "Retrying…" : "Retry connection"}</span>
        </button>
      </div>
    </div>
  );
}
