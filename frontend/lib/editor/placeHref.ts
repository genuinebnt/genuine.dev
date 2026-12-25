/** A link to a post that opens on `words`: some of its text, or the address of a picture in it (`showPlace.ts` finds them). */
export const placeHref = (slug: string, words: string) => `/admin/edit/${slug}?show=${encodeURIComponent(words)}`;
