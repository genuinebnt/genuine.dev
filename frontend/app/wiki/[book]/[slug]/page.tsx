import { renderWikiPage, wikiPageMetadata } from "../../../../components/wiki/wikiRoute";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ book: string; slug: string }> };

export async function generateMetadata({ params }: Params) {
  return wikiPageMetadata((await params).slug);
}

export default async function WikiPageRoute({ params }: Params) {
  return renderWikiPage((await params).slug);
}
