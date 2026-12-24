import type { default as Mermaid } from "mermaid";
import { BROWSER_COLOR_ATTRIBUTES } from "./browserColor";
import { chartStage } from "./chartWatch";
import { reportBrowserError } from "./errorBeacon";
import { followTo } from "./figureFollow";
import { loadMermaid } from "./loadMermaid";
import { isMissingPart, patientLoad } from "./patientLoad";
import { firstRead, fitsColumn, stackedFlowchart } from "./mermaidSource";
import { revealSettled } from "./motion";
import { PHONE_QUERY } from "./phone";

/** A chart's own size; narrower on a screen that cannot take it, so it is drawn to fit rather than cut off. */
const CHART_WIDTH = 700;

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
  // Mermaid's own colours for bars, lines and slices are pale tints of the theme, invisible on a light page.
  const series = Array.from({ length: 8 }, (_, i) => v(`--series-${i + 1}`, muted));
  const chartWidth = Math.min(CHART_WIDTH, window.innerWidth - 40);
  const axis = { LabelColor: muted, TitleColor: muted, TickColor: border, LineColor: border };
  const slices = Object.fromEntries(series.map((colour, i) => [`pie${i + 1}`, colour]));

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: mono,
    // Layout tuned to match the hand-drawn portfolio SVGs: generous spacing, smooth edges.
    flowchart: { curve: "basis", padding: 12, nodeSpacing: 46, rankSpacing: 52, useMaxWidth: true },
    sequence: { useMaxWidth: true, mirrorActors: false },
    xyChart: { useMaxWidth: true, width: chartWidth, height: Math.max(300, Math.round(chartWidth * 0.62)) },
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
      // Charts
      xyChart: {
        backgroundColor: "transparent",
        titleColor: text,
        ...Object.fromEntries(Object.entries(axis).flatMap(([part, colour]) => [[`xAxis${part}`, colour], [`yAxis${part}`, colour]])),
        plotColorPalette: series.join(","),
      },
      ...slices,
      pieOpacity: "1",
      pieStrokeColor: bg,
      pieOuterStrokeColor: border,
      pieTitleTextColor: text,
      pieLegendTextColor: text,
      pieSectionTextColor: "#141414",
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

type Chart = { svg: string; width: number; text: number | null };

/**
 * Draws one chart beside the page and measures it there. A block that is out of sight (in a closed box, an unchosen tab) has no size to
 * draw by, and one in the article would stand empty while it is drawn again, so the text under it would jump.
 */
async function drawChart(mermaid: typeof Mermaid, source: string, column: number): Promise<Chart> {
  const bench = document.createElement("div");
  bench.className = "mermaid-wrap mermaid-bench";
  bench.style.inlineSize = `${column}px`;
  document.body.append(bench);
  try {
    drawn += 1;
    const { svg } = await mermaid.render(`mermaid-${drawn}`, source, bench);
    bench.innerHTML = svg;
    return { svg, ...measured(bench) };
  } finally {
    bench.remove();
  }
}

/** How wide the drawing is and how small its smallest text. */
function measured(bench: HTMLElement): { width: number; text: number | null } {
  const svg = bench.querySelector("svg");
  const labels = [...bench.querySelectorAll("text, tspan, foreignObject *")].filter((label) =>
    [...label.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()),
  );
  return {
    width: svg?.viewBox.baseVal?.width ?? 0,
    text: labels.length > 0 ? Math.min(...labels.map((label) => Number.parseFloat(getComputedStyle(label).fontSize))) : null,
  };
}

async function draw(mermaid: typeof Mermaid, block: HTMLElement) {
  const source = sources.get(block) ?? block.textContent ?? "";
  sources.set(block, source);
  const column = columnOf(block);
  chartStage.now = "drawing";
  let chart = await drawChart(mermaid, source, column);
  // The code window shows a phone's page on a wide screen.
  const onPhone = window.matchMedia(PHONE_QUERY).matches || block.closest('.ed-cw-page[data-width="phone"]') !== null;
  const stacked = onPhone ? stackedFlowchart(source) : null;
  if (stacked && !fitsColumn(chart, column)) {
    // Turned and still too wide, it would scroll and be long as well: a row that scrolls reads better.
    const turned = await drawChart(mermaid, stacked, column);
    if (fitsColumn(turned, column)) chart = turned;
  }
  const first = block.dataset.processed !== "true";
  chartStage.now = "page at rest";
  await pageAtRest(() => hasBeenRead(block));
  const before = block.getBoundingClientRect();
  const read = hasBeenRead(block);
  block.innerHTML = chart.svg;
  block.dataset.processed = "true";
  const strip = block.closest<HTMLElement>(".fig-strip");
  // What the stylesheet needs to know (`.fig-strip`), as the renderer writes it for a hand drawn figure.
  strip?.style.setProperty("--fig-w", `${chart.width}px`);
  if (chart.text !== null) strip?.style.setProperty("--fig-text", `${chart.text}`);
  // It takes another height than its source did: the words the reader has gone on to stay where they are.
  if (read) window.scrollBy({ top: block.getBoundingClientRect().height - before.height, behavior: "instant" });
  if (strip && first) startAtFirstBox(strip, source);
}

/** Whether the reader is past the start of `block`: what they read now is under it. */
function hasBeenRead(block: HTMLElement): boolean {
  const { top, bottom } = block.getBoundingClientRect();
  const header = document.querySelector(".hdr")?.getBoundingClientRect().bottom ?? 0;
  return top < Math.max(0, header) && bottom < window.innerHeight;
}

/** The width the block has, or will have once what hides it opens: that of the nearest box around it that is laid out. */
function columnOf(block: HTMLElement): number {
  for (let at: HTMLElement | null = block.closest<HTMLElement>(".fig-strip") ?? block; at; at = at.parentElement) if (at.clientWidth > 0) return at.clientWidth;
  return window.innerWidth;
}

/** A chart wider than its column scrolls, and its first box may stand anywhere across it: the strip opens there, once it is on the page. */
function startAtFirstBox(strip: HTMLElement, source: string) {
  const shown = new ResizeObserver(() => {
    if (strip.clientWidth === 0) return;
    shown.disconnect();
    if (strip.scrollWidth <= strip.clientWidth) return;
    const boxes = [...strip.querySelectorAll(".node")].map((node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect();
      // `mermaid-3-flowchart-name-0`
      return { name: node.id.replace(/^.*?-flowchart-(.*)-\d+$/, "$1"), left, right, top, bottom };
    });
    const links = [...strip.querySelectorAll<SVGElement>("[data-edge]")].map((link) => link.dataset.id ?? "");
    const box = firstRead(boxes, source, links);
    if (!box) return;
    const origin = strip.getBoundingClientRect().left - strip.scrollLeft;
    strip.scrollLeft = followTo([{ look: "", left: box.left - origin, right: box.right - origin, weight: 1, strength: 1 }], { scroll: strip.scrollLeft, width: strip.clientWidth, content: strip.scrollWidth }, 0);
  });
  shown.observe(strip);
}

// Two drawings at once share Mermaid's configuration and can leave one undrawn, and the editor's preview starts a new one on every
// debounced keystroke. Chained onto one promise they take turns, without the callers knowing of each other.
let queue: Promise<void> = Promise.resolve();

type Next = { block: HTMLElement; near: boolean };

/** The block of `waiting` nearest to the screen, and whether it is on it or about to be. */
function nextToDraw(waiting: Set<HTMLElement>): Next {
  const [nearest] = [...waiting]
    .map((block) => {
      const { top, bottom } = block.getBoundingClientRect();
      return { block, away: Math.max(top - window.innerHeight, -bottom, 0) };
    })
    .sort((a, b) => a.away - b.away);
  return { block: nearest.block, near: nearest.away < window.innerHeight };
}

/** A page that is never at rest, as one with a festival's drawings moving on it, still gets its charts. */
const IDLE_LIMIT_MS = 1000;

/** Lets the page answer the reader between two charts. One that is far off waits until there is nothing else to do. */
function pause(near: boolean): Promise<void> {
  return new Promise((resolve) => {
    // The limit is a timer of our own: WebKit can lose the `timeout` of an idle callback (bug 320787), and then never calls it.
    window.setTimeout(resolve, near ? 0 : IDLE_LIMIT_MS);
    if (!near && "requestIdleCallback" in window) window.requestIdleCallback(() => resolve());
  });
}

/** A page that has not moved for this long is not being scrolled. */
const SCROLL_REST_MS = 150;
/** Faster than this (px per ms) the page is on its way somewhere: a heading picked in the contents, or a fling. */
const RUSH_SPEED = 1;

/** Where the page scrolled to last and when. It slows down before it arrives, so it is `rushing` until it is found at rest. */
const scroll = { top: 0, at: -Infinity, rushing: false };

function noteScroll() {
  const now = performance.now();
  if (Math.abs(window.scrollY - scroll.top) > RUSH_SPEED * (now - scroll.at)) scroll.rushing = true;
  scroll.top = window.scrollY;
  scroll.at = now;
}

/**
 * Waits until a chart can change the page's height. On its way to a heading the page would miss it, and where `held` says the words under
 * the chart are kept in place, keeping them there would stop the scroll that is going on.
 */
async function pageAtRest(held: () => boolean): Promise<void> {
  for (;;) {
    // Drawing held up the page, and with it the news that it scrolls: that comes with the next frame.
    await new Promise((resolve) => window.requestAnimationFrame(resolve));
    const left = SCROLL_REST_MS - (performance.now() - scroll.at);
    if (left <= 0) scroll.rushing = false;
    if (left <= 0 || !(scroll.rushing || held())) return;
    await new Promise((resolve) => window.setTimeout(resolve, left));
  }
}

/** Names the failure in the site's error log, as nobody reads the console of a phone. A chart half written in the editor is not a failure. */
function reportFailure(what: string, error: unknown) {
  console.error(what, error);
  if (!window.location.pathname.startsWith("/admin")) reportBrowserError(new Error(`${what}: ${error instanceof Error ? error.message : error}`, { cause: error }), "render");
}

/** Says in place of the chart that it did not come, with a way to ask again. A chart that is there already, in other colours, stays. */
function showMissed(block: HTMLElement, drawAgain: () => void) {
  if (block.dataset.processed === "true") return;
  const note = document.createElement("div");
  note.className = "fig-missed";
  note.setAttribute("role", "status");
  const again = document.createElement("button");
  again.type = "button";
  again.className = "k-btn xs";
  again.textContent = "Try again";
  again.addEventListener("click", drawAgain);
  note.append("This diagram did not load.", again);
  block.after(note);
}

function clearMissed(block: HTMLElement) {
  if (block.nextElementSibling?.matches(".fig-missed")) block.nextElementSibling.remove();
}

/** Resolves once every chart asked for so far is drawn or has failed. */
export function chartsDrawn(): Promise<void> {
  return queue;
}

/** Draws the `pre.mermaid` blocks under `root`, and again when the page's colours change. Returns the cleanup. */
export function drawMermaid(root: ParentNode): () => void {
  const blocks = [...root.querySelectorAll<HTMLElement>("pre.mermaid")];
  if (blocks.length === 0) return () => {};
  let stopped = false;
  window.addEventListener("scroll", noteScroll, { passive: true });
  const drawThese = async (these: HTMLElement[]) => {
    if (stopped) return;
    these.forEach(clearMissed);
    const missed = (block: HTMLElement) => showMissed(block, drawMissed);
    chartStage.now = "library";
    const loaded = await Promise.all([patientLoad(loadMermaid), labelFontReady()]).catch((error: unknown) => {
      reportFailure("Mermaid did not load", error);
    });
    if (stopped) return;
    if (!loaded) return these.forEach(missed);
    const [mermaid] = loaded;
    configureMermaid(mermaid);
    const waiting = new Set(these);
    while (waiting.size > 0) {
      chartStage.now = "pause";
      await pause(nextToDraw(waiting).near);
      chartStage.now = "reveal";
      await revealSettled();
      if (stopped) return;
      // Asked again: the reader may have scrolled in the meantime.
      const { block } = nextToDraw(waiting);
      waiting.delete(block);
      // Each kind of chart is a file of its own, which Mermaid asks for when it draws the first one.
      await patientLoad(() => draw(mermaid, block)).catch((error: unknown) => {
        reportFailure("Mermaid render failed", error);
        if (stopped) return;
        if (isMissingPart(error)) missed(block);
        // What was written is all there is to show of a chart with a mistake in it.
        else block.dataset.asWritten = "";
      });
    }
  };
  const ask = (these: HTMLElement[]) => {
    // The next page's charts wait for this promise too: one that failed would leave them all undrawn.
    queue = queue.then(() => drawThese(these)).catch((error: unknown) => console.error("Mermaid stopped", error));
  };
  chartStage.now = "queue";
  const drawAll = () => ask(blocks);
  const drawMissed = () => {
    const missed = blocks.filter((block) => block.nextElementSibling?.matches(".fig-missed"));
    if (missed.length > 0) ask(missed);
  };
  drawAll();
  const recoloured = new MutationObserver(drawAll);
  recoloured.observe(document.documentElement, { attributes: true, attributeFilter: BROWSER_COLOR_ATTRIBUTES });
  window.addEventListener("online", drawMissed);
  return () => {
    stopped = true;
    blocks.forEach(clearMissed);
    window.removeEventListener("online", drawMissed);
    recoloured.disconnect();
    window.removeEventListener("scroll", noteScroll);
  };
}
