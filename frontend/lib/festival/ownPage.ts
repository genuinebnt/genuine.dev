import { withWhatFalls } from "./comingDown";
import { drawnFor, type Costume, type Dress, type OwnPage, type Theme } from "./costume";
import { plainHour } from "./hour";
import { atHour, type Look } from "./look";
import { inLowSun } from "./lowSun";
import type { Falling } from "./scatter";
import { isTitled, type SitePage } from "./sitePage";
import { vistaIn, type Frame, type Vista } from "./vista";

/** Makes a theme's drawings for one page, once the page is known and how it looks. */
export type MakeForPage = (look: Look, moving: boolean) => Costume;

/** A page's own picture beside its title, for the place it has there: at the reader's hour, and with what comes down in this theme. */
const pictureOf = (look: Look, moving: boolean, { beside, nothingFalls, isInside, hasNoSky }: OwnPage, falls: Falling | null, frame: Frame): Vista => {
  if (hasNoSky) return beside;
  // Without motion nothing may hang in the air.
  const isDry = !moving || !falls || isInside || nothingFalls === true;
  return inLowSun(look, isDry ? beside : withWhatFalls(beside, falls, frame, nothingFalls), frame, isInside);
};

/**
 * A theme with what it has on this page and nowhere else. The picture beside the title follows the reader's hour, and nothing else on its page does. Where that
 * picture does not come, the page is dressed like one that has nothing of its own.
 */
export async function forPage({ make, pages }: Theme, page: SitePage): Promise<MakeForPage> {
  const own = isTitled(page) ? await drawnFor(pages)?.[page]().catch(() => null) : null;
  return (look, moving) => {
    const here = own?.(look) ?? null;
    const costume = make(isTitled(page) ? atHour(look, plainHour(look.light)) : look, moving, here);
    /** On a phone the scene of Articles is over that title too, where every page has its picture. */
    const overArticles = drawnFor(costume.parts.shelf);
    const falls = drawnFor(costume.falls);
    const place: Dress = (part) => (part.page === "articles" ? (overArticles?.(part) ?? null) : here && part.room && vistaIn(part.room, pictureOf(look, moving, here, falls, part.room)));
    return { ...costume, parts: { ...costume.parts, place: "leftOut" in pages ? pages : place } };
  };
}
