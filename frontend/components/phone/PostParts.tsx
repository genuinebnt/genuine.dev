"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { formatDay } from "../../lib/dates";
import { displayTitle } from "../../lib/displayTitle";
import { glyphCaption, postGlyph } from "../../lib/metadata";
import { postStatus } from "../../lib/statusLabel";
import { PostCover } from "../cover/PostCover";
import TopicPill from "../ui/TopicPill";

/** A post as a phone's lists draw it: what it is about, and what this reader has done with it. */
export type PhonePost = { post: PostItem; topic: { label: string; color: string } | null; percent: number; isNew: boolean; saved: boolean };

const minutesLeft = (post: PostItem, percent: number) => Math.max(1, Math.round(post.reading_min * (1 - percent / 100)));
const colour = (topic: PhonePost["topic"]) => ({ "--c": topic?.color ?? "var(--acc)" }) as CSSProperties;

/** The line under a title: how long it takes, or what is left of it, then its day and its state. */
function Facts({ item }: { item: PhonePost }) {
  const status = postStatus(item.percent > 0 ? item.percent : null, item.isNew);
  return (
    <span className="pa-facts">
      <span>{status?.kind === "progress" ? `${minutesLeft(item.post, item.percent)} min left` : `${item.post.reading_min} min`}</span>
      {item.post.date && <span>{formatDay(item.post.date)}</span>}
      {status?.kind === "read" && <b className="read">Read</b>}
      {status?.kind === "new" && <b className="new">New</b>}
      {item.saved && (
        <svg viewBox="0 0 16 16" fill="currentColor" role="img" aria-label="Saved">
          <path d="M4 2.5h8v11l-4-3-4 3z" />
        </svg>
      )}
    </span>
  );
}

const Reached = ({ percent }: { percent: number }) => <span className="pa-bar" style={{ "--p": percent / 100 } as CSSProperties} />;
const isStarted = (item: PhonePost) => postStatus(item.percent, false)?.kind === "progress";
const isRead = (item: PhonePost) => postStatus(item.percent, false)?.kind === "read";

/** One post of a list: what it says, what it is about, and its drawing. */
export function PostRow({ item, topicSaid }: { item: PhonePost; /** The page's title already names the topic. */ topicSaid?: boolean }) {
  const { post, topic } = item;
  return (
    <Link className="pa-post" href={postPath(post.slug)} data-read={isRead(item) || undefined} data-vt-series={post.series?.name} style={colour(topic)}>
      <span>
        {topic && !topicSaid && <span className="pa-topic">{topic.label}</span>}
        <b data-vt-title>{displayTitle(post.title)}</b>
        {post.summary && <span className="pa-sum">{post.summary}</span>}
        <Facts item={item} />
      </span>
      <span className="pa-cv" aria-hidden="true">
        <PostCover metadata={post.metadata} />
        {isStarted(item) && <Reached percent={item.percent} />}
      </span>
    </Link>
  );
}

/** The newest post, first in the list and as wide as the page. */
export function LeadPost({ item }: { item: PhonePost }) {
  const { post, topic } = item;
  return (
    <Link className="pa-lead" href={postPath(post.slug)} data-vt-series={post.series?.name} style={colour(topic)}>
      <span className="pa-cv">
        <TopicPill label="Newest" color={topic?.color ?? "var(--acc)"} />
        <PostCover metadata={post.metadata} caption={glyphCaption(postGlyph(post.metadata))} />
        {isStarted(item) && <Reached percent={item.percent} />}
      </span>
      {topic && <span className="pa-topic">{topic.label}</span>}
      <b data-vt-title>{displayTitle(post.title)}</b>
      {post.summary && <span className="pa-sum">{post.summary}</span>}
      <Facts item={item} />
    </Link>
  );
}

/** The same post as a card with its drawing on top. */
export function PostCard({ item }: { item: PhonePost }) {
  const { post, topic } = item;
  return (
    <Link className="pa-card" href={postPath(post.slug)} data-vt-series={post.series?.name} style={colour(topic)}>
      <span className="pa-cv">
        {topic && <TopicPill label={topic.label} color={topic.color} />}
        <PostCover metadata={post.metadata} caption={glyphCaption(postGlyph(post.metadata))} />
      </span>
      <b data-vt-title>{displayTitle(post.title)}</b>
      {post.summary && <span className="pa-sum">{post.summary}</span>}
      {isStarted(item) && <Reached percent={item.percent} />}
      <Facts item={item} />
    </Link>
  );
}

/** One line of the timeline: the day, the topic's dot, the title, and how long it takes or how far it was read. */
export function PostTick({ item }: { item: PhonePost }) {
  const { post, topic } = item;
  return (
    <Link className="pa-tick" href={postPath(post.slug)} data-read={isRead(item) || undefined} data-vt-series={post.series?.name} style={colour(topic)}>
      <span>{post.date ? Number(post.date.slice(8, 10)) : ""}</span>
      <i aria-hidden="true" />
      <b data-vt-title>{displayTitle(post.title)}</b>
      <span>{isStarted(item) ? `${Math.round(item.percent)}%` : `${post.reading_min} min`}</span>
    </Link>
  );
}
