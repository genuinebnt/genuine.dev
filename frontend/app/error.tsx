"use client";

import Link from "next/link";
import { useEffect } from "react";

/**
 * Next's App Router error boundary — catches render/render-phase errors
 * anywhere under this segment (i.e. the whole site, since it lives at the
 * root) instead of the framework's default unstyled fallback. There was no
 * boundary at all before this: any uncaught render error showed Next's
 * built-in error screen, which doesn't match the site and (in production)
 * gives the visitor nothing but "something went wrong."
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    document.title = "Something broke — genuine.dev";
    console.error(error);
  }, [error]);

  return (
    <div className="e404-shell">
      <div className="e404-inner">
        <div className="e404-code">
          50<span>0</span>
        </div>
        <div className="e404-title">Something broke.</div>
        <p className="e404-lead">
          An unexpected error stopped this page from rendering. It&rsquo;s been logged — try again,
          or head back to the homepage.
        </p>
        <div className="e404-divider" />
        <div style={{ display: "flex", gap: "10px" }}>
          <button type="button" className="e404-search" onClick={reset} style={{ cursor: "pointer", border: "none" }}>
            <span className="e404-search-ic">↻</span>
            <span>Try again</span>
          </button>
          <Link href="/" className="e404-search" style={{ textDecoration: "none" }}>
            <span className="e404-search-ic">⌂</span>
            <span>Go home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
