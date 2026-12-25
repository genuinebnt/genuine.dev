import type { OnPage } from "../../world";
import type { Vista } from "../../worldTools";

/** One part of the megacity: what is beside the title of its page, and what only that page has on its cards, on its bars and in its margins. */
export type District = { beside: Vista; onPage: OnPage };

/** Where a place beside a title ends at the right, and how high it may be. */
export const RIGHT = 230;
export const HIGH = 122;
