import type { Metadata } from "next";
import { ExtrasNumeralView } from "../../components/extras/ExtrasNumeralView";
import { ExtrasPage } from "../../components/extras/ExtrasPage";
import { FeedPicker } from "../../components/feeds/FeedPicker";
import { getPosts } from "../../lib/api";
import { fetchChangelog } from "../../lib/changelog";
import { feedRows } from "../../lib/feeds";
import { fetchSeriesList } from "../../lib/series";
import { fetchFeedSettings } from "../../lib/siteTheme";
import { fetchTils } from "../../lib/til";
import { fetchTopics } from "../../lib/topic";

export const metadata: Metadata = { title: "Feeds" };
export const dynamic = "force-dynamic";

export default async function Feeds() {
  const [topics, posts, series, settings, tils, changes] = await Promise.all([
    fetchTopics(),
    getPosts(),
    fetchSeriesList(),
    fetchFeedSettings(),
    fetchTils(),
    fetchChangelog(),
  ]);
  const rows = feedRows(topics, posts, series, settings.topic_feeds, { tils, changes: changes.items });
  return (
    <ExtrasPage
      page="feeds"
      eyebrow="Feeds"
      title="Take only what you read"
      lede="Tick the feeds you want and take them all to your reader in one file."
      colour="var(--grn)"
      aside={<ExtrasNumeralView value={rows.length} unit={rows.length === 1 ? "feed" : "feeds"} />}
    >
      <FeedPicker rows={rows} />
    </ExtrasPage>
  );
}
