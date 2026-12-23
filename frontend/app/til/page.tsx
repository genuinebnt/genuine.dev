import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ExtrasNumeralView } from "../../components/extras/ExtrasNumeralView";
import { ExtrasPage } from "../../components/extras/ExtrasPage";
import { NoteList } from "../../components/til/NoteList";
import { dayKey } from "../../lib/dates";
import { fetchTils } from "../../lib/til";
import { fetchSiteFeatures, fetchSiteWords } from "../../lib/siteTheme";
import { fetchTopics } from "../../lib/topic";
import { topicLabels } from "../../components/series/topicLabel";
import { timed } from "../../lib/speed/timed";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await fetchSiteWords()).til, alternates: { types: { "application/rss+xml": "/til.xml", "application/atom+xml": "/til.atom" } } };
}
export const dynamic = "force-dynamic";

export default timed(async function Til() {
  const [features, words] = await Promise.all([fetchSiteFeatures(), fetchSiteWords()]);
  if (!features.til) notFound();
  const [notes, topics] = await Promise.all([fetchTils(), fetchTopics()]);
  return (
    <ExtrasPage
      page="til"
      eyebrow={words.til}
      title="Short notes, between posts"
      colour="var(--acc)"
      aside={<ExtrasNumeralView value={notes.length} unit={notes.length === 1 ? "note" : "notes"} />}
    >
      <NoteList notes={notes} topics={topicLabels(topics)} today={dayKey(new Date())} />
    </ExtrasPage>
  );
});
