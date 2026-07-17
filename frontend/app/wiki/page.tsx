import type { Metadata } from "next";
import { getWiki } from "../../lib/api";
import { buildWikiBooks } from "../../lib/wiki";
import WikiBookList from "../../components/WikiBookList";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wiki",
  description: "Reference notes and how-tos, organized as books.",
};

export default async function WikiIndex() {
  const chapters = await getWiki();
  const books = buildWikiBooks(chapters);

  return <WikiBookList books={books} />;
}
