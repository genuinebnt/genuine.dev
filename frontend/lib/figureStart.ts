import { followTo } from "./figureFollow";
import { firstRead } from "./mermaidSource";

/** The boxes of a Mermaid chart: the server's drawing names them by role, Mermaid's own by class. */
const BOXES = ':is(.node, [data-scene-role="node"] > :is(rect, circle, ellipse, polygon, path))';

/** A chart wider than its column scrolls, and its first box may stand anywhere across it: the strip opens there, once it is on the page. */
export function startAtFirstBox(strip: HTMLElement, runs: string): () => void {
  const shown = new ResizeObserver(() => {
    if (strip.clientWidth === 0) return;
    shown.disconnect();
    if (strip.scrollWidth <= strip.clientWidth) return;
    const boxes = [...strip.querySelectorAll(BOXES)].map((node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      // `mermaid-3-flowchart-name-0`
      return { name: node.id.replace(/^.*?-flowchart-(.*)-\d+$/, "$1"), left, right, top, bottom };
    });
    const links = [...strip.querySelectorAll<SVGElement>("[data-edge]")].map((link) => link.dataset.id ?? "");
    const box = firstRead(boxes, runs, links);
    if (!box) return;
    const origin = strip.getBoundingClientRect().left - strip.scrollLeft;
    strip.scrollLeft = followTo([{ look: "", left: box.left - origin, right: box.right - origin, weight: 1, strength: 1 }], { scroll: strip.scrollLeft, width: strip.clientWidth, content: strip.scrollWidth }, 0);
  });
  shown.observe(strip);
  return () => shown.disconnect();
}

/** The same for the charts under `root` that the server drew, which say what they run (`data-runs`). */
export function startCharts(root: ParentNode): () => void {
  const stops = [...root.querySelectorAll<HTMLElement>(".fig-strip[data-runs]")].map((strip) => startAtFirstBox(strip, strip.dataset.runs ?? ""));
  return () => stops.forEach((stop) => stop());
}
