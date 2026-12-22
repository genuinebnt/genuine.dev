/** The most a formula may be shrunk to end inside the column. Beyond it the letters would look small beside the text, and it scrolls. */
const SMALLEST_FIT = 0.94;

/** The size, as a share of its own, at which a formula `content` wide fits `room`; 1 when it fits already or is too wide to. */
export function fitShare(content: number, room: number): number {
  if (content <= room || content <= 0) return 1;
  // Widths are reported in whole pixels, so half a pixel is kept back.
  const share = (room - 0.5) / content;
  return share >= SMALLEST_FIT ? share : 1;
}

/** Fits the display formulas that are a hair too wide, so the last figure of `240 MB` is not what stands past the edge. */
export async function fitFormulas(formulas: Iterable<HTMLElement>) {
  // KaTeX's own letters arrive after the drawing, and every width changes with them.
  await document.fonts.ready;
  const shares = [...formulas].map((formula) => ({ formula, share: fitShare(formula.scrollWidth, formula.clientWidth) }));
  for (const { formula, share } of shares) if (share < 1) formula.style.fontSize = `${share}em`;
}
