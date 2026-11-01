import { renderWikiPage, wikiPageMetadata } from "../../../components/wiki/wikiRoute";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ book: string }> };

/** A book's own URL is its root page. */
export async function generateMetadata({ params }: Params) {
  return wikiPageMetadata((await params).book);
}

export default async function WikiBookPage({ params }: Params) {
  return renderWikiPage((await params).book);
}
