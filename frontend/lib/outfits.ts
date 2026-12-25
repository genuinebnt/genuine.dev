/**
 * Every theme the site has drawings for. This file imports nothing, so the scripts that Node runs as they are read the same lists
 * (`scripts/festival-pictures.mjs`, `parity/review/layout-screens.mjs`). What each theme must have is `Costume` in `festival/costume.ts`.
 */
export const FESTIVALS = ["christmas", "new_year", "winter", "lunar_new_year", "valentine", "spring", "easter", "night_sky", "autumn", "halloween"] as const;
/** Scenery that lasts all year: the mood of a story or a place, with drawings of our own. */
export const WORLDS = ["quest", "space", "arcade", "neon", "sky", "deep", "ninja", "slice", "tiny", "clockwork", "library", "overgrown", "megacity"] as const;
export type Festival = (typeof FESTIVALS)[number];
export type World = (typeof WORLDS)[number];
export type Outfit = Festival | World;
