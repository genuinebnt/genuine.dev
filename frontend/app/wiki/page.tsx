import type { Metadata } from "next";
import { getWikiBooks } from "../../lib/api";
import WikiShelf from "../../components/wiki/WikiShelf";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Wiki",
  description: "Reference notes and how-tos, organized as books.",
};

export default async function WikiIndex() {
  return <WikiShelf books={await getWikiBooks()} />;
}
