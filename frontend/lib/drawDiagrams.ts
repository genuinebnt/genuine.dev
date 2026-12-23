import { shownDrawing } from "./figures";
import { motionIsReduced, motionScale } from "./motion";

/** How long a drawing's lines take, and the gap between one shape starting and the next (M165). */
const DRAW_MS = 600;
const STEP_MS = 25;
const LAST_STEP = 12;

const SHAPES = "line, path, polyline, polygon, rect, circle, ellipse";

/** A shape with a solid stroke can be drawn along its length; dashes and fills alone only fade. */
export function drawsAsLine(style: { stroke: string; strokeDasharray: string }): boolean {
  return style.stroke !== "none" && style.stroke !== "" && (style.strokeDasharray === "none" || style.strokeDasharray === "");
}

function draw(svg: SVGSVGElement, scale: number) {
  let order = 0;
  svg.querySelectorAll<SVGGraphicsElement>(`${SHAPES}, text`).forEach((shape) => {
    if (shape.closest("defs, marker, clipPath, mask, pattern")) return;
    const delay = Math.min(order++, LAST_STEP) * STEP_MS * scale;
    const style = getComputedStyle(shape);
    const length = shape instanceof SVGGeometryElement && drawsAsLine(style) ? shape.getTotalLength() : 0;
    const timing = { duration: DRAW_MS * scale, delay, easing: "ease-out", fill: "backwards" as const };
    if (!length) {
      shape.animate([{ opacity: 0 }, { opacity: 0, offset: 0.4 }, {}], timing);
      return;
    }
    const hidden = { strokeDasharray: `${length}`, strokeDashoffset: `${length}`, fillOpacity: 0 };
    // An arrowhead sits at the far end from the start, so a line that has one fades in as it grows.
    const from = shape.getAttribute("marker-end") || shape.getAttribute("marker-start") ? { ...hidden, opacity: 0 } : hidden;
    shape.animate([from, { strokeDasharray: `${length}`, strokeDashoffset: "0", fillOpacity: 0, offset: 0.7 }, { strokeDasharray: `${length}`, strokeDashoffset: "0" }], timing);
  });
}

/** Draws each diagram under `root` once, the first time the reader scrolls to it. Returns the cleanup. */
export function drawDiagramsOnView(root: HTMLElement): () => void {
  const figures = root.querySelectorAll<HTMLElement>(".diagram-wrap");
  if (motionIsReduced() || figures.length === 0) return () => {};
  const scale = motionScale();
  const reached = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const figure = entry.target as HTMLElement;
        reached.unobserve(figure);
        figure.style.visibility = "";
        const svg = shownDrawing(figure);
        if (svg) draw(svg, scale);
      }),
    { threshold: 0.25 },
  );
  // Only what is still off screen is held blank and drawn, so a drawing never blinks out in front of the reader.
  const below = [...figures].filter((figure) => figure.getBoundingClientRect().top >= window.innerHeight);
  below.forEach((figure) => {
    figure.style.visibility = "hidden";
    reached.observe(figure);
  });
  return () => {
    reached.disconnect();
    below.forEach((figure) => (figure.style.visibility = ""));
  };
}
