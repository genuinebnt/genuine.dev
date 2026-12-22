import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

export type AnalyticsView = "readers" | "server";

export const VIEW_HREF: Record<AnalyticsView, string> = {
  readers: "/admin/analytics",
  server: "/admin/analytics/server",
};

/** The board's head: crumb, title, the Readers / Server switch and the view's tiles. A phone has the switch in the header's tabs, and the tiles' figures in the view. */
export default function AnalyticsHead({ view, tiles }: { view: AnalyticsView; tiles?: ReactNode }) {
  const fnc = { "--c": "var(--fnc)" } as CSSProperties;
  return (
    <div className="k-ly-head ax-head">
      <div className="k-ly-ttl">
        <div className="k-ly-crumb" style={fnc}>
          <span>Analytics</span>
          <i>/</i>
          <span>{view === "readers" ? "Readers" : "Server"}</span>
        </div>
        {view === "readers" ? (
          <h1 className="k-ly-h1">
            Readers, <em className="rgb">live.</em>
          </h1>
        ) : (
          <h1 className="k-ly-h1">
            The <em className="rgb">server.</em>
          </h1>
        )}
      </div>
      <nav className="k-seg" aria-label="View">
        {(["readers", "server"] as const).map((v) => (
          <Link
            key={v}
            href={VIEW_HREF[v]}
            className={v === view ? "on" : ""}
            aria-current={v === view ? "page" : undefined}
            style={fnc}
          >
            {v === "readers" ? "Readers" : "Server"}
          </Link>
        ))}
      </nav>
      <div className="k-ly-tiles">{tiles}</div>
    </div>
  );
}
