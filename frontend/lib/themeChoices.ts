import type { Outfit } from "./outfits";
import type { OwnChoices } from "./themeOptions";

/** Everywhere a theme can be seen, in the order the settings list it. Each has a switch (`placesOf`), and every theme says what it does there (`DOES`). */
export const PLACES = {
  home: "Home",
  story: "Over the days",
  hidden: "Hidden on Home",
  dusk: "Dawn and dusk",
  cards: "Cards and buttons",
  blocks: "Blocks in articles",
  calm: "Calmer",
  ring: "Progress ring",
  articles: "Articles",
  places: "Other pages",
  line: "Progress line",
  search: "Search",
  series: "Section lines",
  beside: "Line beside a series",
  finished: "Finished post",
  errors: "Error pages",
  footer: "Footer",
  air: "In the margins",
  logo: "Logo and tab",
  menu: "Menu colours",
  admin: "Admin",
  assistant: "Assistant",
} as const;
export type Place = keyof typeof PLACES;
const PLACE_NAMES = Object.keys(PLACES) as Place[];
/** What lies on their cards is so heavy that a page reads calmer with less of it. In the others the two look alike, so every card is dressed and there is no switch. */
const CAN_BE_CALM: readonly Outfit[] = ["christmas", "winter"];
/** The themes with a picture of its own for every page. The others get theirs one after another, and have one scene for a title until then. */
export const ONE_FOR_EVERY_PAGE: readonly Outfit[] = ["megacity", "christmas", "new_year", "winter", "lunar_new_year", "valentine", "spring", "easter", "night_sky", "autumn", "halloween"];
/** The places a theme has a switch for. */
export const placesOf = (outfit: Outfit) => PLACE_NAMES.filter((place) => (place !== "calm" || CAN_BE_CALM.includes(outfit)) && (place !== "places" || ONE_FOR_EVERY_PAGE.includes(outfit)));
/** Taken out by the owner (24 Dec 2026), and kept as a drawing to switch on. */
const OFF_AT_FIRST: readonly Place[] = ["beside"];
const comesOn = (place: Place) => !OFF_AT_FIRST.includes(place);
/** What has no place of its own but is part of others. */
const PART_OF: Partial<Record<Place, readonly Place[]>> = { story: ["home"], hidden: ["home"], dusk: ["home", "places"] };

/** What the owner set differently from how a theme comes. */
export type ThemeChoices = { parts: Partial<Record<Place, boolean>>; own: OwnChoices };
/** A theme that is not in here is as it comes. */
export type Themes = Partial<Record<Outfit, ThemeChoices>>;

const NOTHING_SET: ThemeChoices = { parts: {}, own: {} };
export const choicesOf = (themes: Themes, outfit: Outfit): ThemeChoices => themes[outfit] ?? NOTHING_SET;
/** Whether the switch of a part is on. */
export const isOn = (themes: Themes, outfit: Outfit, place: Place) => placesOf(outfit).includes(place) && (choicesOf(themes, outfit).parts[place] ?? comesOn(place));
/** Whether a switch does nothing, because all that it would be part of is off. */
export const isIdle = (themes: Themes, outfit: Outfit, place: Place) => PART_OF[place]?.every((whole) => !isOn(themes, outfit, whole)) ?? false;
/** The parts a page has to do without. */
export const placesOff = (themes: Themes, outfit: Outfit): ReadonlySet<Place> => new Set(PLACE_NAMES.filter((place) => !isOn(themes, outfit, place)));

/** What the page itself colours or makes ready for a drawing before it is there, with room or by keeping still: the stylesheet asks for these by name (`data-festival-off`). */
const HAS_ROOM: readonly Place[] = ["logo", "menu", "home", "articles", "places", "line", "search", "errors", "footer"];
export const layoutOff = (themes: Themes, outfit: Outfit) => HAS_ROOM.filter((place) => !isOn(themes, outfit, place)).join(" ");

export const without = <T extends object>(all: T, name: keyof T): T => {
  const { [name]: _gone, ...rest } = all;
  return rest as T;
};
/** Only what differs is kept, so a theme that is set back to how it comes leaves nothing behind. */
export function withChoices(themes: Themes, outfit: Outfit, choices: ThemeChoices): Themes {
  const isEmpty = !Object.keys(choices.parts).length && !Object.keys(choices.own).length;
  return isEmpty ? without(themes, outfit) : { ...themes, [outfit]: choices };
}
export function switchPart(themes: Themes, outfit: Outfit, place: Place, on: boolean): Themes {
  const { parts, own } = choicesOf(themes, outfit);
  return withChoices(themes, outfit, { own, parts: on === comesOn(place) ? without(parts, place) : { ...parts, [place]: on } });
}
export const asItComes = (themes: Themes, outfit: Outfit): Themes => without(themes, outfit);
