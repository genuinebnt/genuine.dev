/**
 * The bars of a reading page on a phone (the header's reading bar and the bar under the thumb): out of the way while reading,
 * back on a tap of the page or a real scroll up. The stylesheet does the sliding, from `html[data-chrome="away"]`.
 */

import { slideUnderHeader } from "./slideUnderHeader";

/** How far down the bars stay from the start of the page. */
const LEAVE_AFTER_PX = 40;
/** At the very top they are always there. */
const TOP_PX = 8;
/** How far up a scroll goes before it asks for the bars: looking back a line or two is still reading. */
const RETURN_AFTER_PX = 110;

export type ReaderChrome = { readonly away: boolean; /** How far the page has gone up since it last went down. */ readonly up: number };

export const CHROME_AT_START: ReaderChrome = { away: false, up: 0 };

/** One scroll step, from `from` to `to` px down the page. */
export function stepReaderChrome(state: ReaderChrome, from: number, to: number): ReaderChrome {
  if (to < TOP_PX) return CHROME_AT_START;
  if (to > from) return { away: state.away || to > LEAVE_AFTER_PX, up: 0 };
  const up = state.up + (from - to);
  return { away: state.away && up <= RETURN_AFTER_PX, up };
}

export const readerChromeIsAway = (): boolean => document.documentElement.dataset.chrome === "away";

export function setReaderChrome(away: boolean) {
  const root = document.documentElement;
  if (away === readerChromeIsAway()) return;
  slideUnderHeader(() => {
    if (away) root.dataset.chrome = "away";
    else delete root.dataset.chrome;
  });
}
