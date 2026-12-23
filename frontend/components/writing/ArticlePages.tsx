"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import { API, type PostItem } from "../../lib/api";
import { articleInsights, INSIGHT_KINDS } from "../../lib/articleInsights";
import { postPath } from "../../lib/cmsPages";
import { displayTitle } from "../../lib/displayTitle";
import { isNewPost } from "../../lib/home";
import { MOST_READ_HREF } from "../../lib/navigation";
import { ARTICLE_PAGES, articlesPageAt } from "../../lib/phoneArticles";
import type { PopularPost } from "../../lib/popular";
import { READ_PERCENT, useReadHistory, type ReadHistory } from "../../lib/readHistory";
import { useSavedPosts } from "../../lib/savedPosts";
import type { SeriesRecord } from "../../lib/series";
import { featureIsOn } from "../../lib/siteFeatures";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import type { RankedTopic } from "../../lib/topicPage";
import { parseWritingQuery, recentlyRevised, writingHref, type WritingQuery } from "../../lib/writing";
import { PageHead, PartHead } from "../phone/PageHead";
import { PhonePages, type PhonePage } from "../phone/PhonePages";
import type { PhonePost } from "../phone/PostParts";
import TopicStack from "../topic/TopicStack";
import Meter from "../ui/Meter";
import NumberReels from "../ui/NumberReels";
import RankNumber from "../ui/RankNumber";
import { AllArticles } from "./AllArticles";

/** What every page of Articles is drawn from; both `/writing` and `/topics` fetch it. */
export type ArticlesData = {
  posts: PostItem[];
  topics: Topic[];
  /** The topics in the order of the numbered stack. */
  ranked: RankedTopic[];
  series: SeriesRecord[];
  popular: PopularPost[];
  tagNotes: Record<string, string>;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Articles on a phone (Refresh board 55): the topics, every article and the most read ones as three pages beside each other. */
export function ArticlePages({ posts, topics, ranked, series, popular, tagNotes }: ArticlesData) {
  const pathname = usePathname();
  const params = useSearchParams();
  const at = articlesPageAt(pathname, new URLSearchParams(params));
  const history = useReadHistory();
  const saved = useSavedPosts();
  // "New" is the visitor's own clock, so it waits for the page to mount.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);

  // The list keeps its filters while another page is read; the address then says nothing about them.
  const asked = at === ARTICLE_PAGES.all ? params.toString() : null;
  const [kept, setKept] = useState(asked ?? "");
  if (asked !== null && asked !== kept) setKept(asked);
  const query = parseWritingQuery(new URLSearchParams(asked ?? kept));
  const filter = (patch: Partial<WritingQuery>) => window.history.replaceState(null, "", writingHref(query, patch));

  const names = new Map(topics.map((topic) => [topic.key, topic.label]));
  const nameOf = (key: string) => names.get(key) ?? key;
  const describe = (post: PostItem): PhonePost => {
    const key = deriveTopic(post.metadata);
    return {
      post,
      topic: key ? { label: nameOf(key), color: topicColor(key) } : null,
      percent: history[post.slug]?.percent ?? 0,
      isNew: now !== null && isNewPost(post.date, now),
      saved: saved.has(post.slug),
    };
  };

  const pages: PhonePage[] = [
    {
      label: "Topics",
      href: "/topics",
      count: ranked.length,
      body: (
        <>
          <PageHead note={<p>Every post sits in one topic. Pick one to read it from the start.</p>}>
            <NumberReels value={ranked.length} digits={2} /> <em className="rgb">{ranked.length === 1 ? "topic." : "topics."}</em>
          </PageHead>
          <TopicStack topics={ranked} />
        </>
      ),
    },
    {
      label: "All articles",
      href: writingHref(query, {}),
      count: posts.length,
      body: <AllArticles posts={posts} query={query} reader={{ history, saved }} describe={describe} topics={ranked} tagNote={query.tag ? tagNotes[query.tag] : undefined} onFilter={filter} />,
    },
    { label: "Most read", href: MOST_READ_HREF, body: <MostRead posts={posts} series={series} popular={popular} history={history} nameOf={nameOf} /> },
  ];
  return <PhonePages pages={pages} at={at} />;
}

/** The page after the list: what others read this month, what this reader's own history suggests, and the ways to follow along. */
function MostRead({ posts, series, popular, history, nameOf }: { posts: PostItem[]; series: SeriesRecord[]; popular: PopularPost[]; history: ReadHistory; nameOf: (key: string) => string }) {
  // The history is the browser's, so what follows from it appears once the page has mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const insights = mounted ? articleInsights(posts, series, history, nameOf) : [];
  const revised = recentlyRevised(posts);
  return (
    <>
      <PageHead>
        Most <em className="rgb">read.</em>
      </PageHead>
      {popular.length === 0 && <p className="pa-none">Counted from visits this month, so this fills in as people read.</p>}
      {popular.map((item) => (
        <Link key={item.slug} className="pa-box pa-most" href={item.href} style={{ "--c": topicColor(item.topic ?? undefined) } as CSSProperties}>
          <RankNumber rank={item.rank} large />
          <span>
            <b>{item.title}</b>
            <Meter flat label={`${plural(item.views, "read")} this month`} fraction={item.share} />
          </span>
        </Link>
      ))}

      {insights.length > 0 && <PartHead>From your reading</PartHead>}
      {insights.map((insight) => (
        <section key={insight.key} className="pa-box" style={{ "--c": insight.topic ? topicColor(insight.topic) : "var(--acc)" } as CSSProperties}>
          <span className="pa-kind">{INSIGHT_KINDS[insight.kind]}</span>
          <b>{insight.headline}</b>
          <p>{insight.evidence}</p>
          <Link className="k-btn" href={insight.action.href}>
            {insight.action.label}
          </Link>
        </section>
      ))}

      {revised.length > 0 && <PartHead>Recently revised</PartHead>}
      {revised.length > 0 && (
        <div className="pa-box pa-lines">
          {revised.map((post) => (
            <Link key={post.slug} href={postPath(post.slug)}>
              <span data-vt-title>{displayTitle(post.title)}</span>
              <small>{(history[post.slug]?.percent ?? 0) >= READ_PERCENT ? "Read" : `${post.reading_min} min`}</small>
            </Link>
          ))}
        </div>
      )}

      <PartHead>Follow the writing</PartHead>
      <div className="pa-acts">
        {featureIsOn("newsletter") && (
          <Link className="k-btn go" href="/#subscribe">
            Subscribe
          </Link>
        )}
        <a className="k-btn" href={`${API}/feed.xml`}>
          feed.xml
        </a>
      </div>
    </>
  );
}
