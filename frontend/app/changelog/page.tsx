import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ChangelogList } from "../../components/changelog/Changelog";
import { fetchChangelog } from "../../lib/changelog";
import { fetchTopics, topicInk } from "../../lib/topic";
import EmptyState from "../../components/ui/EmptyState";
import TopicChip from "../../components/ui/TopicChip";

export const metadata: Metadata = { title: "Changelog", alternates: { types: { "application/rss+xml": "/changelog.xml" } } };
export const dynamic = "force-dynamic";

/** "Everything that moved" (ReaderPlus board, Changelog): the change notes of every published post, newest first. */
export default async function Changelog({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { topic: rawTopic } = await searchParams;
  const topic = typeof rawTopic === "string" && rawTopic ? rawTopic : undefined;
  const [first, topics] = await Promise.all([fetchChangelog(topic), fetchTopics()]);
  return (
    <div className="ly-page">
      <section className="fd">
        <div className="k-eyebrow" style={{ "--c": "var(--fnc)" } as CSSProperties}>
          <span className="dot" />
          Changelog
        </div>
        <h1>Everything that moved, newest first.</h1>
        <div className="k-chips">
          <TopicChip label="All topics" color="var(--fg)" selected={!topic} href="/changelog" />
          {topics.map((entry) => (
            <TopicChip key={entry.key} label={entry.label} color={topicInk(entry)} selected={topic === entry.key} href={`/changelog?topic=${entry.key}`} />
          ))}
          <a className="k-chip sm" href="/changelog.xml">
            RSS
          </a>
        </div>
        {first.items.length === 0 ? (
          <EmptyState title="Nothing has changed yet" text="When a published post is revised, the note about it shows up here." />
        ) : (
          <ChangelogList key={topic ?? "all"} first={first} topic={topic} />
        )}
      </section>
    </div>
  );
}
