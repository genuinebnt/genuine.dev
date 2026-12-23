import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

export type AnalyticsView = "readers" | "server" | "ai" | "speed";

const VIEWS: Record<AnalyticsView, { label: string; href: string; title: ReactNode }> = {
  readers: {
    label: "Readers",
    href: "/admin/analytics",
    title: (
      <>
        Readers, <em className="rgb">live.</em>
      </>
    ),
  },
  server: {
    label: "Server",
    href: "/admin/analytics/server",
    title: (
      <>
        The <em className="rgb">server.</em>
      </>
    ),
  },
  ai: {
    label: "AI",
    href: "/admin/analytics/ai",
    title: (
      <>
        AI, <em className="rgb">counted.</em>
      </>
    ),
  },
  speed: {
    label: "Speed",
    href: "/admin/analytics/speed",
    title: (
      <>
        Speed, <em className="rgb">felt.</em>
      </>
    ),
  },
};

/**
 * The board's head: crumb, title, the switch between the views and the view's tiles. AI and Speed have a switch of their own (`aside`)
 * in that place; the header's row still leads to the others. A phone has the switch in the header's tabs, and the tiles' figures
 * in the view.
 */
export default function AnalyticsHead({ view, aside, tiles }: { view: AnalyticsView; aside?: ReactNode; tiles?: ReactNode }) {
  const fnc = { "--c": "var(--fnc)" } as CSSProperties;
  return (
    <div className="k-ly-head ax-head">
      <div className="k-ly-ttl">
        <div className="k-ly-crumb" style={fnc}>
          <span>Analytics</span>
          <i>/</i>
          <span>{VIEWS[view].label}</span>
        </div>
        <h1 className="k-ly-h1">{VIEWS[view].title}</h1>
      </div>
      {aside ?? (
        <nav className="k-seg" aria-label="View">
          {(Object.keys(VIEWS) as AnalyticsView[]).map((v) => (
            <Link key={v} href={VIEWS[v].href} className={v === view ? "on" : ""} aria-current={v === view ? "page" : undefined} style={fnc}>
              {VIEWS[v].label}
            </Link>
          ))}
        </nav>
      )}
      {tiles && <div className="k-ly-tiles">{tiles}</div>}
    </div>
  );
}
