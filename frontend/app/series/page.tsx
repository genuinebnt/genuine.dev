import type { Metadata } from "next";
import { fetchSeriesList } from "../../lib/series";
import SeriesList from "../../components/SeriesList";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Series",
  description: "Multi-part deep dives, grouped and ordered.",
};

export default async function SeriesIndex() {
  const series = (await fetchSeriesList()).filter((s) => s.parts.length > 0);

  return <SeriesList series={series} />;
}
