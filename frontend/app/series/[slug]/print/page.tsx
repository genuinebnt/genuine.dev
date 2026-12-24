import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getDoc } from "../../../../lib/api";
import { SITE_URL } from "../../../../lib/site";
import { fetchSeries, totalReadingMin } from "../../../../lib/series";
import { typesetFormulas } from "../../../../lib/typeset";
import { SeriesPrint } from "../../../../components/series/SeriesPrint";
import { timed } from "../../../../lib/speed/timed";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const series = await fetchSeries(slug);
  // The title becomes the file name in the browser's Save as PDF.
  return { title: series?.name ?? "Series not found", robots: { index: false } };
}

export default timed(async function SeriesPrintPage({ params }: Params) {
  const { slug } = await params;
  const series = await fetchSeries(slug);
  if (!series || series.parts.length === 0) notFound();
  const bodies = await Promise.all(series.parts.map((part) => getDoc("posts", part.slug)));
  const chapters = series.parts.flatMap((part, index) => {
    const body = bodies[index]?.body_html;
    return body ? [{ part: part.part, title: part.title, html: typesetFormulas(body), url: `${SITE_URL}/writing/${part.slug}` }] : [];
  });
  return <SeriesPrint name={series.name} description={series.description} minutes={totalReadingMin(series)} chapters={chapters} />;
});
