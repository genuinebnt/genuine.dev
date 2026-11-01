import type { Metadata } from "next";
import { getWikiBooks } from "../../lib/api";
import { fetchTopicColors, topicColorMap } from "../../lib/siteTheme";
import WikiShelf from "../../components/wiki/WikiShelf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wiki",
  description: "Reference notes and how-tos, organized as books.",
};

export default async function WikiIndex() {
  const [books, topicColors] = await Promise.all([getWikiBooks(), fetchTopicColors()]);
  return <WikiShelf books={books} topicColors={topicColorMap(topicColors)} />;
}
