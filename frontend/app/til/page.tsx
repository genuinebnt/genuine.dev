import type { Metadata } from "next";
import { TilPage } from "../../components/til/TilPage";
import { fetchTils } from "../../lib/til";
import { fetchTopics } from "../../lib/topic";
import { topicLabels } from "../../components/series/topicLabel";

export const metadata: Metadata = { title: "TIL", alternates: { types: { "application/rss+xml": "/til.xml", "application/atom+xml": "/til.atom" } } };
export const dynamic = "force-dynamic";

export default async function Til() {
  const [notes, topics] = await Promise.all([fetchTils(), fetchTopics()]);
  return <TilPage notes={notes} topics={topicLabels(topics)} />;
}
