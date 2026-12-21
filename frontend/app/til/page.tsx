import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TilPage } from "../../components/til/TilPage";
import { fetchTils } from "../../lib/til";
import { fetchSiteFeatures, fetchSiteWords } from "../../lib/siteTheme";
import { fetchTopics } from "../../lib/topic";
import { topicLabels } from "../../components/series/topicLabel";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await fetchSiteWords()).til, alternates: { types: { "application/rss+xml": "/til.xml", "application/atom+xml": "/til.atom" } } };
}
export const dynamic = "force-dynamic";

export default async function Til() {
  const [features, words] = await Promise.all([fetchSiteFeatures(), fetchSiteWords()]);
  if (!features.til) notFound();
  const [notes, topics] = await Promise.all([fetchTils(), fetchTopics()]);
  return <TilPage notes={notes} topics={topicLabels(topics)} name={words.til} />;
}
