import type { OwnPage } from "../../costume";

/** One part of the megacity: what is beside the title of its page, and what only that page has on its cards, on its bars and in its margins. */
export type District = OwnPage & Required<Pick<OwnPage, "onPage">>;
