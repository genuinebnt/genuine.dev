import type { Metadata } from "next";
import { ChangelogList, ChangelogNumeral } from "../../components/changelog/Changelog";
import { ExtrasPage } from "../../components/extras/ExtrasPage";
import { topicLabels } from "../../components/series/topicLabel";
import EmptyState from "../../components/ui/EmptyState";
import ScrollStrip from "../../components/ui/ScrollStrip";
import TopicChip from "../../components/ui/TopicChip";
import { fetchChangelog } from "../../lib/changelog";
import { dayKey } from "../../lib/dates";
import { fetchExtrasCounts } from "../../lib/extras";
import { fetchTopics, topicInk } from "../../lib/topic";
import { timed } from "../../lib/speed/timed";

export const metadata: Metadata = { title: "Changelog", alternates: { types: { "application/rss+xml": "/changelog.xml" } } };
export const dynamic = "force-dynamic";

/** "Everything that moved" (docs/redesign board 53): the change notes of every published post, newest first. */
export default timed(async function Changelog({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { topic: rawTopic } = await searchParams;
  const topic = typeof rawTopic === "string" && rawTopic ? rawTopic : undefined;
  const [first, topics, counts] = await Promise.all([fetchChangelog(topic), fetchTopics(), fetchExtrasCounts()]);
  return (
    <ExtrasPage
      page="changelog"
      eyebrow="Changelog"
      title="Everything that moved"
      lede="Every revision to a published post, newest first."
      colour="var(--fnc)"
      aside={<ChangelogNumeral items={first.items} total={topic ? first.items.length : counts.changelog} />}
    >
      <ScrollStrip className="chg-topics" label="Topic" selected={topic ?? null}>
        <TopicChip label="All topics" color="var(--fg)" selected={!topic} href="/changelog" />
        {topics.map((entry) => (
          <TopicChip key={entry.key} label={entry.label} color={topicInk(entry)} selected={topic === entry.key} href={`/changelog?topic=${entry.key}`} />
        ))}
        <a className="k-chip sm chg-rss" href="/changelog.xml">
          RSS
        </a>
      </ScrollStrip>
      {first.items.length === 0 ? (
        <EmptyState title="Nothing has changed yet" text="When a published post is revised, the note about it shows up here." />
      ) : (
        <ChangelogList key={topic ?? "all"} first={first} topic={topic} topics={topicLabels(topics)} today={dayKey(new Date())} record={!topic} />
      )}
    </ExtrasPage>
  );
});
