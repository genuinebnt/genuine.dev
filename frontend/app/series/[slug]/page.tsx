import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchSeriesList } from "../../../lib/series";
import { fetchTopics } from "../../../lib/topic";
import { SeriesPage } from "../../../components/series/SeriesPage";
import { topicLabels } from "../../../components/series/topicLabel";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const series = (await fetchSeriesList()).find((s) => s.slug === slug);
  if (!series) return { title: "Series not found" };
  return { title: series.name, description: series.description };
}

export default async function SeriesDetail({ params }: Params) {
  const { slug } = await params;
  const [list, topics] = await Promise.all([fetchSeriesList(), fetchTopics()]);
  const current = list.find((s) => s.slug === slug);
  if (!current) notFound();
  return <SeriesPage list={list} current={current} topics={topicLabels(topics)} />;
}
