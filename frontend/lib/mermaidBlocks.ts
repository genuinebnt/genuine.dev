import type { default as Mermaid } from "mermaid";
import { BROWSER_COLOR_ATTRIBUTES } from "./browserColor";
import { stackedFlowchart } from "./mermaidSource";
import { PHONE_QUERY } from "./phone";

/**
 * Configure Mermaid to render in the app's own palette + mono font instead of its
 * default theme, so diagrams blend into posts. Re-read before every drawing so the current
 * theme + per-post topic accent are picked up.
 */
function configureMermaid(mermaid: typeof Mermaid) {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  const bg = v("--bg", "#0d0f12");
  const surface = v("--panel", "#13161b");
  const surface2 = v("--raise", "#1a1e25");
  const border = v("--line", "#2e3540");
  const text = v("--fg", "#e2e6ee");
  const muted = v("--mut", "#6b7280");
  const acc = v("--acc", "#00d4a4");
  const mono = v("--mono", "ui-monospace, monospace");

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: mono,
    // Layout tuned to match the hand-drawn portfolio SVGs: generous spacing, smooth edges.
    flowchart: { curve: "basis", padding: 12, nodeSpacing: 46, rankSpacing: 52, useMaxWidth: true },
    sequence: { useMaxWidth: true, mirrorActors: false },
    themeVariables: {
      fontFamily: mono,
      fontSize: "13px",
      background: bg,
      // Flowchart nodes
      primaryColor: surface,
      primaryBorderColor: border,
      primaryTextColor: text,
      secondaryColor: surface2,
      secondaryBorderColor: border,
      secondaryTextColor: text,
      tertiaryColor: surface2,
      tertiaryBorderColor: border,
      tertiaryTextColor: text,
      mainBkg: surface,
      nodeBorder: border,
      nodeTextColor: text,
      lineColor: muted,
      textColor: text,
      titleColor: text,
      edgeLabelBackground: bg,
      clusterBkg: surface2,
      clusterBorder: border,
      // Sequence diagrams — accent the actors to tie into the brand
      actorBkg: surface,
      actorBorder: acc,
      actorTextColor: text,
      actorLineColor: muted,
      signalColor: text,
      signalTextColor: muted,
      labelBoxBkgColor: surface2,
      labelBoxBorderColor: border,
      labelTextColor: text,
      loopTextColor: muted,
      noteBkgColor: surface2,
      noteBorderColor: border,
      noteTextColor: text,
    },
  });
}

/** Longer than this, a font that has not arrived is not waited for. */
const FONT_WAIT_MS = 3000;

/** The boxes are sized to their words, so the words' font has to be there first: a font that arrives later makes them spill out. */
async function labelFontReady() {
  const mono = getComputedStyle(document.documentElement).getPropertyValue("--mono");
  const loaded = document.fonts.load(`500 13px ${mono}`).catch(() => undefined);
  await Promise.race([loaded, new Promise((resolve) => window.setTimeout(resolve, FONT_WAIT_MS))]);
}

/** What was written, kept because the drawing takes its place in the page. */
const sources = new WeakMap<HTMLElement, string>();
let drawn = 0;

async function draw(mermaid: typeof Mermaid, block: HTMLElement) {
  const source = sources.get(block) ?? block.textContent ?? "";
  sources.set(block, source);
  const render = async (text: string) => {
    drawn += 1;
    block.innerHTML = (await mermaid.render(`mermaid-${drawn}`, text, block)).svg;
    block.dataset.processed = "true";
    measure(block);
  };
  await render(source);
  const stacked = window.matchMedia(PHONE_QUERY).matches ? stackedFlowchart(source) : null;
  if (!stacked || !scrolls(block)) return;
  await render(stacked);
  // Turned and still too wide, it would scroll and be long as well: a row that scrolls reads better.
  if (scrolls(block)) await render(source);
}

/** Tells the stylesheet how wide the drawing is and how small its smallest text (`.fig-strip`), as the renderer does for a hand drawn one. */
function measure(block: HTMLElement) {
  const strip = block.closest<HTMLElement>(".fig-strip");
  const svg = block.querySelector("svg");
  const width = svg?.viewBox.baseVal?.width;
  if (!strip || !svg || !width) return;
  const labels = [...svg.querySelectorAll("text, tspan, foreignObject *")].filter((label) => [...label.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()));
  strip.style.setProperty("--fig-w", `${width}px`);
  if (labels.length > 0) strip.style.setProperty("--fig-text", `${Math.min(...labels.map((label) => Number.parseFloat(getComputedStyle(label).fontSize)))}`);
}

/** Whether the drawing is wider than the column at a size at which it can be read. */
function scrolls(block: HTMLElement): boolean {
  const strip = block.closest(".fig-strip");
  return strip !== null && strip.scrollWidth > strip.clientWidth + 1;
}

// Two drawings at once share Mermaid's configuration and can leave one undrawn, and the editor's preview starts a new one on every
// debounced keystroke. Chained onto one promise they take turns, without the callers knowing of each other.
let queue: Promise<void> = Promise.resolve();

/** Draws the `pre.mermaid` blocks under `root`, and again when the page's colours change. Returns the cleanup. */
export function drawMermaid(root: ParentNode): () => void {
  const blocks = [...root.querySelectorAll<HTMLElement>("pre.mermaid")];
  if (blocks.length === 0) return () => {};
  let stopped = false;
  const drawAll = () => {
    queue = queue.then(async () => {
      if (stopped) return;
      const [{ default: mermaid }] = await Promise.all([import("mermaid"), labelFontReady()]);
      configureMermaid(mermaid);
      for (const block of blocks) {
        if (stopped) return;
        await draw(mermaid, block).catch((error: unknown) => console.error("Mermaid render failed", error));
      }
    });
  };
  drawAll();
  const recoloured = new MutationObserver(drawAll);
  recoloured.observe(document.documentElement, { attributes: true, attributeFilter: BROWSER_COLOR_ATTRIBUTES });
  return () => {
    stopped = true;
    recoloured.disconnect();
  };
}
