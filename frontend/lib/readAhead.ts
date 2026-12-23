import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";

/** `router.prefetch` with this brings the page itself; without it only the skeleton shown while the page is on its way. */
export const WHOLE_PAGE = { kind: PrefetchKind.FULL };

/** How long a mouse or the focus rests on a link before its page is worth fetching. */
export const MEANS_IT_AFTER_MS = 60;

/** How far down the article a reader must be before the next page is worth fetching. */
export const READ_AHEAD_FRACTION = 0.7;

type ConnectionHint = { saveData?: boolean; effectiveType?: string } | undefined;

/** What the browser says of the connection. Not every one does. */
export const connectionHint = (): ConnectionHint => (navigator as Navigator & { connection?: ConnectionHint }).connection;

/** Fetching ahead is only a courtesy on a fast, unmetered link; skip it when the reader asked to save data. */
export function mayReadAhead(connection: ConnectionHint): boolean {
  if (!connection) return true;
  if (connection.saveData) return false;
  return connection.effectiveType === undefined || connection.effectiveType === "4g";
}

/** The fraction of the page the reader has scrolled past, counting the viewport's bottom edge. */
export function scrolledFraction(scrollTop: number, viewportHeight: number, pageHeight: number): number {
  if (pageHeight <= 0) return 0;
  return Math.min(1, (scrollTop + viewportHeight) / pageHeight);
}
