import type { Metadata } from "next";
import { getWikiBooksOrThrow } from "../../lib/api";
import { fetchTopics } from "../../lib/topic";
import WikiShelf from "../../components/wiki/WikiShelf";
import { timed } from "../../lib/speed/timed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wiki",
  description: "Reference notes and how-tos, organized as books.",
};

export default timed(async function WikiIndex() {
  const [books, topics] = await Promise.all([getWikiBooksOrThrow(), fetchTopics()]);
  return <WikiShelf books={books} topics={topics} />;
});
