import { drawnFor, type Costume, type Dress, type Theme } from "./costume";
import type { Look } from "./look";
import { isTitled, type SitePage } from "./sitePage";
import { vistaIn } from "./vista";

/** Makes a theme's drawings for one page, once the page is known and how it looks. */
export type MakeForPage = (look: Look, moving: boolean) => Costume;

/** A theme with what it has on this page and nowhere else. Where that does not come, the page is dressed like one that has nothing of its own. */
export async function forPage({ make, pages }: Theme, page: SitePage): Promise<MakeForPage> {
  const own = isTitled(page) ? await drawnFor(pages)?.[page]().catch(() => null) : null;
  return (look, moving) => {
    const here = own?.(look) ?? null;
    const costume = make(look, moving, here);
    /** On a phone the scene of Articles is over that title too, where every page has its picture. */
    const overArticles = drawnFor(costume.parts.shelf);
    const place: Dress = (part) => (part.page === "articles" ? (overArticles?.(part) ?? null) : here && part.room && vistaIn(part.room, here.beside));
    return { ...costume, parts: { ...costume.parts, place: "leftOut" in pages ? pages : place } };
  };
}
