import { DAY_MS } from "./dates";
import { isWorld, outfitOn, type Day, type FestivalSettings, type Outfit, type World } from "./festivals";
import { isOn } from "./themeChoices";

/**
 * Who asks for a share picture on the phone or computer of the person who sends the link, anew for each message. The picture goes along in
 * that message and nobody else is handed it. Everyone else (Facebook, X, LinkedIn, Slack, Discord, Telegram, search engines) keeps a copy on
 * servers of their own and may show it to others for months.
 *
 * WhatsApp says `WhatsApp/2.26.1.72 A`, and Signal uses its name. Messages on Apple's devices names three others at once, behind Safari; each
 * of those three by itself is a server. What is not known is taken for one that keeps. ADR 2026-12-24-share-picture-in-the-theme has the sources.
 */
const SENDERS = [/^WhatsApp\//, /Safari\/\S+ facebookexternalhit\/\S+ Facebot Twitterbot\//];
export const keepsPictures = (userAgent: string | null) => !SENDERS.some((sender) => sender.test(userAgent ?? ""));

const HOUR_MS = DAY_MS / 24;
/** Every date it is somewhere on earth: the last place to begin a day is twelve hours behind Greenwich, the first is fourteen ahead. */
function daysOnEarth(now: Date): Day[] {
  const [first, last] = [-12, 14].map((hours) => Math.floor((now.getTime() + hours * HOUR_MS) / DAY_MS));
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

/** The picture is Home's scene, so a theme whose scene is switched off has none. */
const withScene = <T extends Outfit>({ themes }: FestivalSettings, outfit: T | null): T | null => (outfit && isOn(themes, outfit, "home") ? outfit : null);

/** The world the owner picked for the whole year. It is the site's own look until they pick another, so everyone's picture may show it. */
export const worldForAll = (settings: FestivalSettings | null): World | null => (settings && isWorld(settings.between) ? withScene(settings, settings.between) : null);

/**
 * The theme in a share picture, or `null` for the plain card. A festival shows only while it is on for whoever may open the link, wherever
 * they are, and only to who keeps no copy: no other site may still show it when it is over.
 */
export function shareTheme(settings: FestivalSettings, now: Date, userAgent: string | null): Outfit | null {
  if (keepsPictures(userAgent)) return worldForAll(settings);
  const worn = daysOnEarth(now).map((day) => outfitOn(settings, day));
  const isSame = worn.every((outfit) => outfit === worn[0]);
  // A world has no last day to be shown past.
  return withScene(settings, isSame ? worn[0] : (worn.find((outfit) => outfit !== null && isWorld(outfit)) ?? null));
}
