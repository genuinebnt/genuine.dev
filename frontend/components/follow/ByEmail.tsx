"use client";

import Link from "next/link";
import { useState } from "react";
import { issueDay, type DigestCadence, type NewsletterIssue } from "../../lib/newsletter";
import type { SeriesRecord } from "../../lib/series";
import { Fold } from "../extras/Fold";
import { NewsletterForm } from "../footer/NewsletterForm";
import { IssueList } from "../newsletter/IssueList";

type Choice = "posts" | "digest" | "series";

/** Emails shown beside the form; the rest wait behind a button. */
const SHOWN = 3;

const DIGEST: Record<DigestCadence, { label: string; says: string }> = {
  weekly: { label: "Weekly digest", says: "One email a week with everything new, and none in a week without posts." },
  monthly: { label: "Monthly digest", says: "One email a month with everything new, and none in a month without posts." },
};

/**
 * Follow by email (docs/redesign board 58): what to be sent, the address, and beside it the emails that went out last, so a reader
 * sees what they would get. It offers the digest only while the owner sends one. `id` tells the desktop's form from the phone's.
 */
export function ByEmail({ id, series, digest, issues, summaries }: { id: string; series: SeriesRecord[]; digest: DigestCadence | null; issues: NewsletterIssue[]; summaries: Record<string, string> }) {
  return (
    <div className="fo-email">
      <SignUp id={id} series={series.filter((one) => one.parts.length > 0)} digest={digest} />
      <PastEmails issues={issues} summaries={summaries} />
    </div>
  );
}

function SignUp({ id, series, digest }: { id: string; series: SeriesRecord[]; digest: DigestCadence | null }) {
  const [choice, setChoice] = useState<Choice>("posts");
  const [picked, setPicked] = useState(series[0]);
  const choices: { key: Choice; label: string; says: string }[] = [
    { key: "posts", label: "Every post", says: "One email when a new post goes up: its title, a short summary and one link." },
    ...(digest ? [{ key: "digest" as const, ...DIGEST[digest] }] : []),
    ...(series.length > 0 ? [{ key: "series" as const, label: "One series", says: "One email for each new part of the series you pick. Nothing else." }] : []),
  ];
  return (
    <div className="fo-form">
      {choices.length > 1 && (
        <div className="k-seg" role="radiogroup" aria-label="What to send">
          {choices.map(({ key, label }) => (
            <button key={key} type="button" role="radio" aria-checked={choice === key} className={choice === key ? "on" : ""} onClick={() => setChoice(key)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <p className="fo-says">{choices.find(({ key }) => key === choice)?.says}</p>
      {choice === "series" && (
        <div className="fo-series" role="radiogroup" aria-label="Series">
          {series.map((one) => (
            <button key={one.slug} type="button" role="radio" aria-checked={picked === one} className={picked === one ? "k-chip on" : "k-chip"} onClick={() => setPicked(one)}>
              {one.name}
            </button>
          ))}
        </div>
      )}
      <NewsletterForm id={id} digest={choice === "digest"} series={choice === "series" ? picked : undefined} />
      <p className="xt-meta">No tracking pixels. Leave in one click.</p>
    </div>
  );
}

function PastEmails({ issues, summaries }: { issues: NewsletterIssue[]; summaries: Record<string, string> }) {
  const [all, setAll] = useState(false);
  const [last, ...before] = issues.slice(0, SHOWN);
  const older = issues.slice(SHOWN);
  return (
    <div className="fo-past">
      <div className="fo-last">
        <h2 className="xt-label">
          <span className="dot" />
          Last sent
        </h2>
        {!last && <p className="fo-none">Nothing sent yet. The first one goes out with the next post.</p>}
        {last && (
          <Link className="fo-issue" href={`/writing/${last.slug}`}>
            {/* The post's own share card: a fixed-size PNG this site draws, so there is nothing for next/image to resize. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/social/${last.slug}`} alt="" width={1200} height={630} />
            <span>
              <b>{last.title}</b>
              <small>
                {issueDay(last.sent_on)} · {last.reading_min} min read
              </small>
            </span>
          </Link>
        )}
        {before.length > 0 && (
          <ul>
            {before.map((issue) => (
              <li key={issue.number}>
                <Link href={`/writing/${issue.slug}`}>
                  <span>{issue.title}</span>
                  <small>{issueDay(issue.sent_on)}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {older.length > 0 && (
        <div className="fo-older">
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)}>
            {all ? "Hide the older emails" : `All ${issues.length} past emails`}
          </button>
          <Fold open={all}>
            <IssueList issues={older} summaries={summaries} />
          </Fold>
        </div>
      )}
    </div>
  );
}
