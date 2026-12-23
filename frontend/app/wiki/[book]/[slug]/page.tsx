import { renderWikiPage, wikiPageMetadata } from "../../../../components/wiki/wikiRoute";
import { timed } from "../../../../lib/speed/timed";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ book: string; slug: string }> };

export async function generateMetadata({ params }: Params) {
  return wikiPageMetadata((await params).slug);
}

export default timed(async function WikiPageRoute({ params }: Params) {
  return renderWikiPage((await params).slug);
});
