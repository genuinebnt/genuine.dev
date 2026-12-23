"use client";

import { useSearchParams } from "next/navigation";
import type { CSSProperties } from "react";
import type { FeedRow } from "../../lib/feeds";
import { FOLLOW_PAGES } from "../../lib/navigation";
import type { DigestCadence, NewsletterIssue } from "../../lib/newsletter";
import type { SeriesRecord } from "../../lib/series";
import { ExtrasHead } from "../extras/ExtrasHead";
import { FeedPicker } from "../feeds/FeedPicker";
import { HeaderPlace } from "../header/HeaderPlace";
import { PageHead } from "../phone/PageHead";
import { PhonePages, type PhonePage } from "../phone/PhonePages";
import { ByEmail } from "./ByEmail";

/** What the email part needs; `null` while the owner has the newsletter off. */
export type EmailOffer = { digest: DigestCadence | null; series: SeriesRecord[]; issues: NewsletterIssue[]; summaries: Record<string, string> };

const COLOUR = { "--c": "var(--grn)" } as CSSProperties;

/**
 * Every way to follow the site (docs/redesign board 58): by email and in a reader app. One under the other on a desktop, two pages
 * one swipe apart on a phone.
 */
export function FollowPage({ feeds, email }: { feeds: FeedRow[]; email: EmailOffer | null }) {
  const asked = useSearchParams().get("by") === "feed" ? FOLLOW_PAGES.feeds.href : FOLLOW_PAGES.email.href;
  const pages: PhonePage[] = [
    ...(email
      ? [
          {
            ...FOLLOW_PAGES.email,
            title: "Follow",
            body: (
              <div className="xt" style={COLOUR}>
                <PageHead note={<p>A new post, in your inbox.</p>}>
                  Get the <em className="rgb">next one.</em>
                </PageHead>
                <ByEmail id="follow-email-phone" {...email} />
              </div>
            ),
          },
        ]
      : []),
    {
      ...FOLLOW_PAGES.feeds,
      title: "Follow in a reader app",
      body: (
        <div className="xt" style={COLOUR}>
          <PageHead note={<p>Copy an address into your app, or tick a few and take one file.</p>}>
            In a <em className="rgb">reader app.</em>
          </PageHead>
          <FeedPicker rows={feeds} />
        </div>
      ),
    },
  ];

  return (
    <>
      <HeaderPlace here="Follow" />
      <PhonePages color="var(--grn)" at={Math.max(0, pages.findIndex((page) => page.href === asked))} pages={pages} />
      <div className="ly-page">
        <div className="xt" style={COLOUR}>
          <ExtrasHead eyebrow="Follow" title="Get the next one" lede={`${email ? "By email or in a reader app. " : ""}Take everything, or only what you read.`} />
          {email && (
            <section className="fo-way" id="email" aria-labelledby="follow-by-email">
              <h2 id="follow-by-email">{FOLLOW_PAGES.email.label}</h2>
              <ByEmail id="follow-email" {...email} />
            </section>
          )}
          <section className="fo-way" id="feeds" aria-labelledby="follow-in-an-app">
            <h2 id="follow-in-an-app">{FOLLOW_PAGES.feeds.label}</h2>
            <FeedPicker rows={feeds} />
          </section>
        </div>
      </div>
    </>
  );
}
