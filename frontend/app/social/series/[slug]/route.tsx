import { plural } from "../../../../lib/plural";
import { SITE_URL } from "../../../../lib/site";
import { fetchSeriesList } from "../../../../lib/series";
import { sectionCardModel } from "../../../../lib/socialCard";
import { renderCard } from "../../../../lib/socialImage";

/** A series' share image: its name over the site accent, with the part count. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const series = (await fetchSeriesList()).find((s) => s.slug === slug);
  if (!series) return new Response("Not found", { status: 404 });
  const parts = series.parts.length;
  return renderCard(
    request,
    sectionCardModel({
      eyebrow: `Series · ${plural(parts, "part")}`,
      title: series.name,
      topicColor: null,
      siteUrl: SITE_URL,
    }),
  );
}
