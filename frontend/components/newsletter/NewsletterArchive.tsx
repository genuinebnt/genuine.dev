import Link from "next/link";
import type { CSSProperties } from "react";
import { issueDay, type NewsletterIssue } from "../../lib/newsletter";

/** "Every issue, on the web" (Extras board): lets a new reader see what they would get before subscribing. */
export function NewsletterArchive({ issues }: { issues: NewsletterIssue[] }) {
  return (
    <div className="ly-page">
      <section className="fd">
        <div className="k-eyebrow" style={{ "--c": "var(--grn)" } as CSSProperties}>
          <span className="dot" />
          Newsletter archive
        </div>
        <h1>Every issue, on the web</h1>
        {issues.length === 0 ? (
          <div className="k-empty">
            <h4>No issues yet</h4>
            <p>Each new post is emailed to subscribers; the emails collect here.</p>
          </div>
        ) : (
          <div className="ly-cards">
            {issues.map((issue) => (
              <Link key={issue.number} className="ly-it" href={`/writing/${issue.slug}`} style={{ "--c": "var(--grn)" } as CSSProperties}>
                <div className="ly-itt">
                  <h5>
                    #{issue.number} · {issue.title}
                  </h5>
                  <span>{issueDay(issue.sent_on)}</span>
                </div>
                <p>1 post · {issue.reading_min} min read</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
