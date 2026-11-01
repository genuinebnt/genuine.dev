import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { fetchSeries, seriesTopic, totalReadingMin } from "../../../lib/series";
import { topicColor } from "../../../lib/topic";
import { PageHeader } from "../../../components/ui/PageHeader";
import SeriesPartsList from "../../../components/SeriesPartsList";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const series = await fetchSeries(slug);
  if (!series) return { title: "Series not found" };
  return {
    title: series.name,
    description: `A ${series.parts.length}-part series.`,
  };
}

export default async function SeriesDetail({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const series = await fetchSeries(slug);
  if (!series) notFound();

  const topic = seriesTopic(series);
  const color = topicColor(topic);

  return (
    <div className="series-page">
      <PageHeader
        eyebrow="Series"
        title={series.name}
        action={
          <span className="series-back-row series-back-row--inline">
            <Link href="/series" className="series-back">
              ← all series
            </Link>
            <Link href="/writing" className="series-back">
              all articles →
            </Link>
          </span>
        }
      />

      <div className="series-detail-meta">
        {topic && <span style={{ color }}>{topic}</span>}
        <span>{series.parts.length} parts</span>
        <span>{totalReadingMin(series)} min total</span>
      </div>

      <SeriesPartsList series={series} color={color} />
    </div>
  );
}
