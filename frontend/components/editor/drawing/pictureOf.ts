import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { withheldMedia } from "../../../lib/editor/withheldMedia";
import { activateRenderedDoc } from "../../DocInteractive";

/**
 * A picture of a drawing as a reader sees it, for a model to look at. The block is drawn beside the page the way a post draws it, and its
 * SVG is copied with the styles it came out with, because the site's colours do not exist outside the page.
 */

/** The width a post gives a drawing on a wide screen. */
const COLUMN = 720;
/** Models read small text in a picture this many times its size; more only costs. */
const SCALE = 2;
const LONGEST_SIDE = 1_800;
/** How long Mermaid may take over a drawing before it is not looked at. */
const PATIENCE_MS = 8_000;

const STYLES = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "opacity", "filter", "color", "display", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline", "text-transform", "marker-start", "marker-mid", "marker-end"];

/** The first drawing in `root` that takes up room: a flow holds one layout for wide columns and one for narrow. */
const shownSvg = (root: HTMLElement) => [...root.querySelectorAll<SVGSVGElement>(":is(.diagram-wrap, .mermaid-wrap, .mermaid) svg")].find((svg) => svg.getBoundingClientRect().width > 40) ?? null;

function whenDrawn(root: HTMLElement): Promise<SVGSVGElement | null> {
  return new Promise((resolve) => {
    const found = shownSvg(root);
    if (found) return resolve(found);
    const settle = (svg: SVGSVGElement | null) => {
      watcher.disconnect();
      window.clearTimeout(timer);
      resolve(svg);
    };
    const watcher = new MutationObserver(() => {
      const svg = shownSvg(root);
      if (svg) settle(svg);
    });
    const timer = window.setTimeout(() => settle(null), PATIENCE_MS);
    watcher.observe(root, { childList: true, subtree: true });
  });
}

/** `svg` with the styles it is shown with written into it. */
function standalone(svg: SVGSVGElement, width: number, height: number): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const originals = [svg, ...svg.querySelectorAll<SVGElement>("*")];
  const copies = [copy, ...copy.querySelectorAll<SVGElement>("*")];
  originals.forEach((original, index) => {
    if (original.closest("defs, style, title, desc") && !original.closest("marker")) return;
    const shown = getComputedStyle(original);
    for (const name of STYLES) copies[index].style.setProperty(name, shown.getPropertyValue(name));
  });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  copy.style.maxWidth = "none";
  return new XMLSerializer().serializeToString(copy);
}

function loaded(address: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("the drawing could not be read as a picture"));
    image.src = address;
  });
}

async function painted(svg: SVGSVGElement): Promise<string> {
  const { width, height } = svg.getBoundingClientRect();
  const scale = Math.min(SCALE, LONGEST_SIDE / Math.max(width, height));
  const [wide, high] = [Math.round(width * scale), Math.round(height * scale)];
  const address = URL.createObjectURL(new Blob([standalone(svg, wide, high)], { type: "image/svg+xml" }));
  try {
    const image = await loaded(address);
    const canvas = document.createElement("canvas");
    canvas.width = wide;
    canvas.height = high;
    const ink = canvas.getContext("2d");
    if (!ink) throw new Error("no canvas");
    ink.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#ffffff";
    ink.fillRect(0, 0, wide, high);
    ink.drawImage(image, 0, 0, wide, high);
    // Throws when the browser counts the picture as another site's, as Safari does for text laid out by HTML.
    return canvas.toDataURL("image/png").replace(/^data:[^,]*,/, "");
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** The drawing in `block` as a base64 PNG, or null when it holds none or this browser cannot make a picture of it. */
export async function pictureOf(block: string): Promise<string | null> {
  const bench = document.createElement("div");
  bench.className = "nv-render px";
  bench.inert = true;
  // On the screen but unseen: Mermaid measures its text, and leaves what is far from the screen for later.
  bench.style.cssText = `position: fixed; inset: 0 auto auto 0; inline-size: ${COLUMN}px; max-inline-size: none; opacity: 0; z-index: -1; pointer-events: none;`;
  bench.innerHTML = withheldMedia(loadedRenderer().render(block).html);
  document.body.append(bench);
  const rest = activateRenderedDoc(bench);
  try {
    const svg = await whenDrawn(bench);
    return svg && (await painted(svg));
  } catch {
    return null;
  } finally {
    rest?.();
    bench.remove();
  }
}
