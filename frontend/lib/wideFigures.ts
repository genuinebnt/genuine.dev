/**
 * Wide figures (M180): a table or diagram that needs more room than the text column is let out to the width of
 * the page frame on a desktop, while the text keeps its measure. Pure geometry, so it is testable without a browser.
 */

/** Below this window width the frame has no spare room and the figure scrolls inside the column instead. */
export const WIDE_MIN_WINDOW = 1100;

type Span = { left: number; width: number };

/** How far a figure in `column` reaches left, and how wide it becomes, to cover `frame`; null when there is nothing to gain. */
export function wideSpan(frame: Span, column: Span): { marginLeft: number; width: number } | null {
  if (frame.width <= column.width + 1) return null;
  return { marginLeft: frame.left - column.left, width: frame.width };
}

/** Whether a table (or a diagram's drawing) is wider than the column it sits in. */
export function needsRoom(contentWidth: number, columnWidth: number): boolean {
  return contentWidth > columnWidth + 1;
}
