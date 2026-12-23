import { renderWikiPage, wikiPageMetadata } from "../../../components/wiki/wikiRoute";
import { timed } from "../../../lib/speed/timed";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ book: string }> };

/** A book's own URL is its root page. */
export async function generateMetadata({ params }: Params) {
  return wikiPageMetadata((await params).book);
}

export default timed(async function WikiBookPage({ params }: Params) {
  return renderWikiPage((await params).book);
});
