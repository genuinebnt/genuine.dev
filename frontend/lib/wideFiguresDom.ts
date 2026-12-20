import { needsRoom, WIDE_MIN_WINDOW, wideSpan } from "./wideFigures";

const TABLES = ".tbl-x, .tableWrapper";
const DIAGRAMS = ".diagram-wrap";
const PLAYERS = ".pl.pl-wide";

/** The width a diagram's drawing wants: its SVG's own viewBox. */
function drawingWidth(figure: Element): number {
  const box = figure.querySelector("svg")?.viewBox.baseVal;
  return box?.width ?? 0;
}

function release(figure: HTMLElement) {
  figure.classList.remove("is-wide");
  figure.style.removeProperty("--wide-ml");
  figure.style.removeProperty("--wide-w");
}

/**
 * Lets the tables and diagrams that need it out of the text column to the page frame's width (M180). A figure the
 * column holds stays where it is; so does everything on a narrow window or a phone.
 */
export function applyWideFigures(root: HTMLElement) {
  const frame = root.closest<HTMLElement>(".post-frame");
  const figures = root.querySelectorAll<HTMLElement>(`${TABLES}, ${DIAGRAMS}, ${PLAYERS}`);
  const roomy = frame && window.innerWidth >= WIDE_MIN_WINDOW;
  for (const figure of figures) {
    release(figure);
    if (!roomy) continue;
    const column = root.getBoundingClientRect();
    const style = getComputedStyle(frame);
    const inner = {
      left: frame.getBoundingClientRect().left + parseFloat(style.paddingLeft),
      width: frame.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
    };
    const wants = figure.matches(PLAYERS)
      ? true
      : figure.matches(TABLES)
        ? needsRoom(figure.querySelector("table")?.scrollWidth ?? 0, figure.clientWidth)
        : needsRoom(drawingWidth(figure), figure.clientWidth);
    const span = wants ? wideSpan(inner, { left: column.left, width: column.width }) : null;
    if (!span) continue;
    figure.classList.add("is-wide");
    figure.style.setProperty("--wide-ml", `${span.marginLeft}px`);
    figure.style.setProperty("--wide-w", `${span.width}px`);
  }
}
