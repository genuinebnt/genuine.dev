import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Offline — genuine.dev" };

/** Shown by the service worker when a navigation fails and nothing is cached. */
export default function OfflinePage() {
  return (
    <div className="e404-shell">
      <div className="e404-inner">
        <div className="e404-code">offline</div>
        <h1 className="e404-title">No connection.</h1>
        <p className="e404-lead">
          You&apos;re offline and this page isn&apos;t cached yet. Pages you&apos;ve already
          visited stay readable — try one of those, or reconnect and reload.
        </p>
        <div className="e404-divider" />
        <div className="e404-links">
          <Link href="/">Home</Link>
          <Link href="/blog">Articles</Link>
          <Link href="/projects">Projects</Link>
        </div>
      </div>
    </div>
  );
}
