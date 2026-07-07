import type { Metadata } from "next";
import { getPosts } from "../../lib/api";
import { groupSeries } from "../../lib/series";
import SeriesList from "../../components/SeriesList";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Series",
  description: "Multi-part deep dives, grouped and ordered.",
};

export default async function SeriesIndex() {
  const posts = await getPosts();
  const series = groupSeries(posts);

  return <SeriesList series={series} />;
}
