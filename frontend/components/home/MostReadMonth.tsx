import Link from "next/link";
import type { CSSProperties } from "react";
import type { PopularPost } from "../../lib/popular";
import { topicColor } from "../../lib/topic";

/** Home's "Most read this month" (docs/redesign Main): ranked from real visits, left out until there are any. */
export function MostReadMonth({ popular }: { popular: PopularPost[] }) {
  if (popular.length === 0) return null;
  return (
    <section className="k-sec wide">
      <div className="k-sech">
        <span className="t">Most read this month</span>
        <span className="rule" />
        <Link className="c" href="/writing">
          all writing →
        </Link>
      </div>
      <div className="k-g3 k-stag">
        {popular.map((item, index) => (
          <Link
            key={item.slug}
            className="ly-it k-lift"
            href={item.href}
            style={{ "--i": index, "--c": topicColor(item.topic ?? undefined), "--w": `${Math.round(item.share * 100)}%` } as CSSProperties}
          >
            <div className="ly-itt">
              <h5>{item.title}</h5>
              <span>#{item.rank}</span>
            </div>
            <span className="ly-itb" />
          </Link>
        ))}
      </div>
    </section>
  );
}
