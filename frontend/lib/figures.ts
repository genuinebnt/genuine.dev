/** Numbered figures (M181): "Figure 3" in the text links to the third captioned diagram. */

export type FigurePart = { text: string; figure?: number };

const REFERENCE = /\bFigures? (\d+)\b/g;

/** Splits prose around its "Figure n" mentions; a number with no such figure stays plain text. */
export function splitFigureRefs(text: string, figureCount: number): FigurePart[] {
  const parts: FigurePart[] = [];
  let last = 0;
  for (const match of text.matchAll(REFERENCE)) {
    const n = Number(match[1]);
    if (n < 1 || n > figureCount) continue;
    const start = match.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: match[0], figure: n });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** The id the page gives the nth figure, for links and `#` jumps. */
export const figureId = (n: number): string => `figure-${n}`;

export type FigureBox = { n: number; top: number; bottom: number };

/**
 * The figure to pin while its text is being read (M264): the first one the page names in the reading zone (from the
 * reading line down to `zoneEnd`) whose drawing is out of view. A figure already on screen needs no pin.
 */
export function figureToPin(
  mentions: readonly { n: number; top: number }[],
  figures: readonly FigureBox[],
  viewportHeight: number,
  line: number,
  zoneEnd: number,
): number | null {
  for (const mention of mentions) {
    if (mention.top < line - 40 || mention.top > zoneEnd) continue;
    const figure = figures.find((f) => f.n === mention.n);
    if (!figure) continue;
    const visible = figure.bottom > 0 && figure.top < viewportHeight;
    return visible ? null : mention.n;
  }
  return null;
}

/**
 * The drawing a figure shows now: the current step of a player, or whichever layout of a `:::flow` its column has room for (the
 * other one is in the page, hidden).
 */
export function shownDrawing(figure: Element): SVGSVGElement | null {
  const drawings = [...figure.querySelectorAll<SVGSVGElement>(".fig-strip > svg, .pl-step.on svg, .mermaid svg")];
  return drawings.find((svg) => svg.getClientRects().length > 0) ?? drawings[0] ?? null;
}
