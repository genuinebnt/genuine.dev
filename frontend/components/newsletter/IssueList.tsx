"use client";

import Link from "next/link";
import { issueDay, type NewsletterIssue } from "../../lib/newsletter";
import { Fold } from "../extras/Fold";
import { useOneOpen } from "../extras/useOneOpen";

const issueNumber = (number: number) => String(number).padStart(2, "0");

/** The sent issues, newest first, one open with its opening lines and cover (docs/redesign board 53). */
export function IssueList({ issues, summaries }: { issues: NewsletterIssue[]; summaries: Record<string, string> }) {
  const { open, toggle } = useOneOpen(issues[0]?.slug ?? null);

  if (issues.length === 0) {
    return (
      <div className="xt-panel nl-empty">
        <b aria-hidden data-n="01" />
        <p>No issues yet. The first one goes out with the next post.</p>
      </div>
    );
  }
  return (
    <div className="xt-panel">
      {issues.map((issue) => {
        const isOpen = open === issue.slug;
        return (
          <article key={issue.number} className="xt-row nl-issue" data-open={isOpen ? "" : undefined}>
            <p className="nl-no" aria-hidden>
              {issueNumber(issue.number)}
            </p>
            <div className="nl-main">
              <h2>
                <button type="button" aria-expanded={isOpen} onClick={(event) => toggle(issue.slug, event.currentTarget)}>
                  <span className="xt-sr">Issue {issue.number}: </span>
                  <span className="nl-title">{issue.title}</span>
                  <span className="xt-meta">
                    {issueDay(issue.sent_on)} · {issue.reading_min} min read
                  </span>
                </button>
              </h2>
              <Fold open={isOpen}>
                <div className="nl-open">
                  {summaries[issue.slug] && <p>{summaries[issue.slug]}</p>}
                  <Link className="k-btn go" href={`/writing/${issue.slug}`}>
                    Read the issue
                  </Link>
                </div>
              </Fold>
            </div>
            {isOpen && (
              // The post's own share card: a fixed-size PNG this site draws, so there is nothing for next/image to resize.
              // eslint-disable-next-line @next/next/no-img-element
              <img className="nl-cover" src={`/social/${issue.slug}`} alt="" loading="lazy" width={1200} height={630} />
            )}
          </article>
        );
      })}
    </div>
  );
}
