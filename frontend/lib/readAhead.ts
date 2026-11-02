/** How far down the article a reader must be before the next page is worth fetching. */
export const READ_AHEAD_FRACTION = 0.7;

type ConnectionHint = { saveData?: boolean; effectiveType?: string } | undefined;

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
