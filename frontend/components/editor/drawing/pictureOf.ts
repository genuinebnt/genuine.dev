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

const STYLES = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-opacity", "stroke-linecap", "stroke-linejoin", "paint-order", "opacity", "filter", "color", "display", "font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline", "text-transform", "marker-start", "marker-mid", "marker-end"];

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

/** One drawing to paint, with the words that stand under it. */
type Drawing = { svg: SVGSVGElement; caption: string };

/** Room for a caption, and between the steps of a sequence. */
const CAPTION = 22;
const GAP = 16;
/** Two steps of a sequence stand side by side, each at this part of a column. */
const STEP_WIDTH = 0.62;

const inkOf = (name: string, otherwise: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || otherwise;

/** Paints the drawings on one sheet: a single one as large as it is shown, the steps of a sequence two to a row, numbered and captioned. */
async function painted(drawings: Drawing[]): Promise<string> {
  const isSequence = drawings.length > 1;
  const sizes = drawings.map(({ svg }) => {
    const { width, height } = svg.getBoundingClientRect();
    return isSequence ? { width: width * STEP_WIDTH, height: height * STEP_WIDTH } : { width, height };
  });
  const perRow = isSequence ? 2 : 1;
  const cell = Math.max(...sizes.map(({ width }) => width));
  const rows = Array.from({ length: Math.ceil(drawings.length / perRow) }, (_, row) => Math.max(...sizes.slice(row * perRow, (row + 1) * perRow).map(({ height }) => height)) + (isSequence ? CAPTION + GAP : 0));
  const [width, height] = [perRow * cell + (perRow - 1) * GAP, rows.reduce((sum, row) => sum + row, 0)];
  const scale = Math.min(SCALE, LONGEST_SIDE / Math.max(width, height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ink = canvas.getContext("2d");
  if (!ink) throw new Error("no canvas");
  ink.fillStyle = inkOf("--bg", "#ffffff");
  ink.fillRect(0, 0, canvas.width, canvas.height);
  for (const [index, { svg, caption }] of drawings.entries()) {
    const [wide, high] = [Math.round(sizes[index].width * scale), Math.round(sizes[index].height * scale)];
    const x = (index % perRow) * (cell + GAP) * scale;
    let y = rows.slice(0, Math.floor(index / perRow)).reduce((sum, row) => sum + row, 0) * scale;
    if (isSequence) {
      ink.fillStyle = inkOf("--fg", "#111111");
      ink.font = `${12 * scale}px sans-serif`;
      ink.fillText(`${index + 1}. ${caption}`, x, y + CAPTION * 0.7 * scale, cell * scale);
      y += CAPTION * scale;
    }
    const address = URL.createObjectURL(new Blob([standalone(svg, wide, high)], { type: "image/svg+xml" }));
    try {
      ink.drawImage(await loaded(address), x, y, wide, high);
    } finally {
      URL.revokeObjectURL(address);
    }
  }
  // Throws when the browser counts the picture as another site's, as Safari does for text laid out by HTML.
  return canvas.toDataURL("image/png").replace(/^data:[^,]*,/, "");
}

/** More steps than this are too small to read on one sheet, so only the first ones are shown. */
const MOST_STEPS = 8;

/** A block as the drawings in it: each step of a sequence on its own, as a reader has only one of them on show. */
function drawingsOf(block: string): { markdown: string; caption: string }[] {
  const steps = [...block.matchAll(/^:::step\s+"([^"]*)"[ \t]*\n([\s\S]*?<\/svg>)/gm)];
  if (steps.length === 0) return [{ markdown: block, caption: "" }];
  return steps.slice(0, MOST_STEPS).map(([, caption, svg]) => ({ markdown: `:::diagram\n${svg.slice(svg.indexOf("<svg"))}\n:::`, caption }));
}

/** The drawing in `block`, or all the steps of a sequence, as one base64 PNG; null when it holds none or this browser cannot make a picture of it. */
export async function pictureOf(block: string): Promise<string | null> {
  const bench = document.createElement("div");
  bench.className = "nv-render px";
  bench.inert = true;
  // What a press brings in fades in (`lib/pressMotion.ts`), and a drawing copied in its first moment would be a blank picture.
  bench.dataset.ownMotion = "";
  // On the screen but unseen: Mermaid measures its text, and leaves what is far from the screen for later.
  bench.style.cssText = `position: fixed; inset: 0 auto auto 0; inline-size: ${COLUMN}px; max-inline-size: none; opacity: 0; z-index: -1; pointer-events: none;`;
  const parts = drawingsOf(block).map(({ markdown, caption }) => {
    const host = document.createElement("div");
    host.innerHTML = withheldMedia(loadedRenderer().render(markdown).html);
    bench.append(host);
    return { host, caption };
  });
  document.body.append(bench);
  const rest = activateRenderedDoc(bench);
  try {
    const drawings = await Promise.all(parts.map(async ({ host, caption }) => ({ svg: await whenDrawn(host), caption })));
    const drawn = drawings.filter((drawing): drawing is Drawing => drawing.svg !== null);
    return drawn.length > 0 ? await painted(drawn) : null;
  } catch {
    return null;
  } finally {
    rest?.();
    bench.remove();
  }
}
