import type { CSSProperties, ReactNode } from "react";
import { getPosts } from "../../lib/api";
import { extrasTabs, fetchExtrasCounts, type ExtrasKey } from "../../lib/extras";
import { feedRows } from "../../lib/feeds";
import { fetchSeriesList } from "../../lib/series";
import { fetchFeedSettings, fetchSiteFeatures, fetchSiteWords } from "../../lib/siteTheme";
import { fetchTopics } from "../../lib/topic";
import { ExtrasSwitcher } from "./ExtrasSwitcher";

async function feedCount(): Promise<number> {
  const [topics, posts, series, settings] = await Promise.all([fetchTopics(), getPosts(), fetchSeriesList(), fetchFeedSettings()]);
  return feedRows(topics, posts, series, settings.topic_feeds).length;
}

/**
 * The frame the glossary, guestbook, short notes, changelog, newsletter and feeds share
 * (docs/redesign board 53): a title with one large number beside it, the switcher between
 * the six, then the page. `colour` is the page's own, used on the number and the switcher.
 */
export async function ExtrasPage({
  page,
  eyebrow,
  title,
  lede,
  aside,
  colour,
  children,
}: {
  page: ExtrasKey;
  eyebrow: string;
  title: string;
  lede?: string;
  aside: ReactNode;
  colour: string;
  children: ReactNode;
}) {
  const [counts, features, words, feeds] = await Promise.all([fetchExtrasCounts(), fetchSiteFeatures(), fetchSiteWords(), feedCount()]);
  return (
    <div className="ly-page">
      <div className="xt" style={{ "--c": colour } as CSSProperties}>
        <header className="xt-head">
          <div>
            <div className="k-eyebrow">
              <span className="dot" />
              {eyebrow}
            </div>
            <h1>{title}</h1>
            {lede && <p className="xt-lede">{lede}</p>}
          </div>
          {aside}
        </header>
        <ExtrasSwitcher tabs={extrasTabs(counts, features, words, feeds)} current={page} />
        {children}
      </div>
    </div>
  );
}
