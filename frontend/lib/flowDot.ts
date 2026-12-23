import { motionIsReduced } from "./motion";

const SVG = "http://www.w3.org/2000/svg";
const RADIUS = 6;
/** How long the dot takes along one arrow, and at most for all the arrows of a step. */
const PER_ARROW_MS = 900;
const LONGEST_MS = 1800;

/** The frame each drawing's dot is waiting for. */
const frames = new WeakMap<SVGSVGElement, number>();

/** Where the dot is `share` of the way along arrows of these lengths: which one, and how far into it. It eases into and out of each. */
export function placeOnArrows(lengths: readonly number[], share: number): { arrow: number; at: number } {
  const passed = Math.min(share, 1) * lengths.length;
  const arrow = Math.min(Math.floor(passed), lengths.length - 1);
  const part = passed - arrow;
  const eased = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
  return { arrow, at: lengths[arrow] * eased };
}

/**
 * Sends a dot along the arrows a step lights, in the step's order; a step without one has the dot on its first box. `null` takes the dot
 * away. It is put at the end at once when `still`, and for a reader who asked for less motion.
 */
export function moveDot(figure: HTMLElement, lit: readonly string[] | null, still = false) {
  for (const svg of figure.querySelectorAll<SVGSVGElement>(".fig-strip > svg")) {
    cancelAnimationFrame(frames.get(svg) ?? 0);
    const dot = svg.querySelector<SVGCircleElement>(".flow-dot");
    // Only the layout on show can be measured; the other one gets its dot with the next step.
    if (!lit || svg.getClientRects().length === 0) {
      dot?.remove();
      continue;
    }
    run(svg, dot ?? addDot(svg), lit, still || motionIsReduced());
  }
}

function addDot(svg: SVGSVGElement): SVGCircleElement {
  const dot = document.createElementNS(SVG, "circle");
  dot.setAttribute("class", "flow-dot");
  dot.setAttribute("r", String(RADIUS));
  svg.append(dot);
  return dot;
}

function run(svg: SVGSVGElement, dot: SVGCircleElement, lit: readonly string[], still: boolean) {
  const put = ({ x, y }: { x: number; y: number }) => {
    dot.setAttribute("cx", String(x));
    dot.setAttribute("cy", String(y));
  };
  const drawn = (id: string, shape: string) => svg.querySelector<SVGGeometryElement>(`[data-part="${CSS.escape(id)}"] > ${shape}`) ?? [];
  const arrows = lit.flatMap((id) => drawn(id, "path[marker-end]"));
  if (arrows.length === 0) {
    const [box] = lit.flatMap((id) => drawn(id, "rect[stroke]"));
    if (!box) return dot.remove();
    const size = (name: string) => Number(box.getAttribute(name));
    return put({ x: size("x") + size("width") / 2, y: size("y") });
  }
  const lengths = arrows.map((arrow) => arrow.getTotalLength());
  const show = (share: number) => {
    const { arrow, at } = placeOnArrows(lengths, share);
    put(arrows[arrow].getPointAtLength(at));
  };
  if (still) return show(1);
  const takes = Math.min(PER_ARROW_MS * arrows.length, LONGEST_MS);
  const start = performance.now();
  const step = (now: number) => {
    const share = Math.max(0, (now - start) / takes);
    show(share);
    if (share < 1) frames.set(svg, requestAnimationFrame(step));
  };
  show(0);
  frames.set(svg, requestAnimationFrame(step));
}
