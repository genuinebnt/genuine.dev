import Link from "next/link";
import type { CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { postsInYear, weeklyDensity } from "../../lib/home";
import { plural } from "../../lib/plural";

const MONTH_TICKS = ["Jan", "Mar", "May", "Jul", "Sep", "Nov"];

/** The year at a glance: one cell per week, stronger for busier weeks. Links to the timeline. */
export function YearGlance({ posts, year }: { posts: PostItem[]; year: number }) {
  return (
    <section style={{ paddingTop: 20 }}>
      <Link className="k-tbar hm-year k-lift" href="/writing?view=timeline">
        <div>
          <div className="k-lab">{year} at a glance</div>
          <b>{plural(postsInYear(posts, year).length, "post")}</b>
        </div>
        <div>
          <div className="k-dens">
            {weeklyDensity(posts, year).map((o, week) => (
              <i key={week} style={{ "--o": o } as CSSProperties} />
            ))}
          </div>
          <div className="k-axis">
            {MONTH_TICKS.map((m) => (
              <span key={m}>{m}</span>
            ))}
          </div>
        </div>
        <div className="k-cap">Timeline view →</div>
      </Link>
    </section>
  );
}
