import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPosts } from "../../../lib/api";
import { findSeries, totalReadingMin } from "../../../lib/series";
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
  const series = findSeries(await getPosts(), slug);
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
  const posts = await getPosts();
  const series = findSeries(posts, slug);
  if (!series) notFound();

  const color = topicColor(series.topic);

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
        {series.topic && <span style={{ color }}>{series.topic}</span>}
        <span>{series.parts.length} parts</span>
        <span>{totalReadingMin(series)} min total</span>
      </div>

      <SeriesPartsList series={series} color={color} />
    </div>
  );
}
