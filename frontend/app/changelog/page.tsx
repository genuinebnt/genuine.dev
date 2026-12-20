import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { ChangelogList } from "../../components/changelog/Changelog";
import { fetchChangelog } from "../../lib/changelog";
import { fetchTopics } from "../../lib/topic";
import EmptyState from "../../components/ui/EmptyState";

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
          <Link className={`k-chip sm${topic ? "" : " on"}`} href="/changelog">
            All topics
          </Link>
          {topics.map((entry) => (
            <Link key={entry.key} className={`k-chip sm${topic === entry.key ? " on" : ""}`} href={`/changelog?topic=${entry.key}`}>
              {entry.label}
            </Link>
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
