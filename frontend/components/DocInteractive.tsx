"use client";

// Static, though KaTeX itself is not (`lib/katex.ts`): Next supports global CSS imports only at module scope.
import "katex/dist/katex.min.css";
import { attachNoteHovercardControls } from "../lib/noteHovercards";
import { fadeEdges } from "../lib/edgeFade";
import { shownDrawing, stepDrawing } from "../lib/figures";
import { openDrawings, openImageLightbox } from "../lib/imageLightbox";
import { activateRunnableBlocks } from "../lib/runnableBlocks";
import { CHECK_SVG, COPIED_MS, copyText, flashCopied, lightCopied } from "../lib/copyCheck";
import { attachCodeEnds } from "../lib/codeEnd";
import { attachCodeNumbers } from "../lib/codeNumberTips";
import { attachCodeToggles } from "../lib/codeToggles";
import { openTab } from "../lib/docTabs";
import { attachChartCompare } from "../lib/chartCompare";
import { attachExplores } from "../lib/explore";
import { attachMemoryFollow } from "../lib/memoryFollow";
import { attachVideos } from "../lib/videoBlocks";
import { attachToys } from "../lib/toy/frame";
import { attachSteps } from "../lib/stepTicks";
import { attachPlayers, playerStep, showPlayerStep, stopPlayer } from "../lib/diagramPlayer";
import { attachFollowers } from "../lib/followText";
import { drawFormula, loadKatex } from "../lib/katex";
import { patientLoad } from "../lib/patientLoad";
import { plural } from "../lib/plural";
import { oncePageSettled } from "../lib/pageSettled";
import { startCharts } from "../lib/figureStart";
import { drawMermaid } from "../lib/mermaidBlocks";
import { motionIsReduced } from "../lib/motion";
import { onTabListKey } from "../lib/tabKeys";
import { activateTraceBlocks } from "../lib/traceBlock";

/**
 * The code project reader (folding, find, zip) is tens of kilobytes and most posts have no
 * `:::codebase` block, so it loads only for a page that has one.
 */
function activateCodeProjectsOnDemand(root: ParentNode): () => void {
  if (!root.querySelector("figure.cp[data-cp]")) return () => undefined;
  let cancelled = false;
  let deactivate: (() => void) | null = null;
  void patientLoad(() => import("../lib/codeProject/activate")).then(({ activateCodeProjects }) => {
    if (!cancelled) deactivate = activateCodeProjects(root);
  });
  return () => {
    cancelled = true;
    deactivate?.();
  };
}

/**
 * Typesets the renderer's formulas: a `:::math` block, and `$…$` or `$$…$$` in a sentence. A page arrives with them drawn
 * (`lib/typeset.ts`), so KaTeX is fetched only for text the browser asked for itself: a preview, a note that slides in.
 */
export async function renderMath(root: ParentNode) {
  const undrawn = () => [...root.querySelectorAll<HTMLElement>(".math-block[data-math], [data-math-style]")].filter(
    (formula) => formula.textContent?.trim() && !formula.querySelector(".katex, .katex-error"),
  );
  if (undrawn().length === 0) return;
  await loadKatex();
  // Asked again: another call may have drawn one meanwhile, and what a drawn formula says is not its TeX any more.
  for (const formula of undrawn()) drawFormula(formula, (formula.textContent ?? "").trim(), formula.dataset.mathStyle !== "inline");
}

/**
 * Give each footnote reference a copy of its note, right after it, so the reader's
 * Notes setting can place notes in the margin or show them on hover; comrak's list at
 * the end stays, for the End setting and wherever the margin is too narrow. Which of
 * the two shows is CSS (`html[data-notes]`, `.has-notes`), so changing the setting
 * needs no second pass over the page.
 */
function attachNoteBodies(root: HTMLElement) {
  const section = root.querySelector<HTMLElement>("section.footnotes");
  if (!section || root.classList.contains("has-notes")) return;

  const notes = new Map<string, string>();
  section.querySelectorAll<HTMLLIElement>("li[id]").forEach((li) => {
    const clone = li.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("a.footnote-backref").forEach((a) => a.remove());
    // A note beside the text is inline content, so the single wrapping <p> goes.
    const paragraph = clone.querySelector("p");
    notes.set(li.id, (paragraph ?? clone).innerHTML.trim());
  });

  root.querySelectorAll<HTMLElement>("sup.footnote-ref").forEach((sup) => {
    const link = sup.querySelector("a");
    const body = notes.get(link?.getAttribute("href")?.replace(/^#/, "") ?? "");
    if (!body || !link) return;
    const note = document.createElement("span");
    note.className = "sidenote";
    note.setAttribute("role", "note");
    note.innerHTML = body;
    const mark = document.createElement("b");
    mark.textContent = link.textContent;
    note.prepend(mark);
    sup.after(note);
  });
  root.classList.add("has-notes");
}

function attachHeadingAnchors(proseRoot: HTMLElement) {
  const headings = proseRoot.querySelectorAll<HTMLElement>("h2, h3, h4");
  headings.forEach((h) => {
    // The renderer's own empty link per heading is a tab stop with no name a reader can see; the copy button below is the one stop.
    h.querySelectorAll("a.anchor").forEach((link) => {
      link.setAttribute("tabindex", "-1");
      link.setAttribute("aria-hidden", "true");
    });
    if (h.querySelector(".heading-anchor")) return;
    const anchor = h.querySelector<HTMLAnchorElement>("a[id]");
    const id = anchor?.id ?? h.id;
    if (!id) return;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "heading-anchor";
    btn.setAttribute("aria-label", "Copy link to section");
    btn.textContent = "#";
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      const url = `${window.location.origin}${window.location.pathname}#${id}`;
      if (await copyText(url)) flashCopied(btn, CHECK_SVG);
      else window.location.hash = id;
    });
    h.classList.add("has-anchor");
    h.appendChild(btn);
  });
}

function attachImageLightbox(proseRoot: HTMLElement) {
  const images = Array.from(proseRoot.querySelectorAll<HTMLImageElement>(".px img, .prose img, .panel-prose img")).filter(
    (img) => !img.closest(".cb, .mermaid-wrap"),
  );
  images.forEach((img, at) => {
    img.style.cursor = "zoom-in";
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    const open = () => openImageLightbox(images, at);
    img.addEventListener("click", open);
    img.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      open();
    });
  });
}

/** A drawing on its own, or on the stage of a player. It opens larger in the viewer. */
const DRAWN_FIGURES = ".diagram-wrap, .mermaid-wrap";

/** Opens the drawing when `target` is its button or the drawing itself. A player with a drawing per step opens at its step, paused, with them all. */
function openFigureAt(target: HTMLElement): boolean {
  const figure = target.closest<HTMLElement>(".pl") ?? target.closest<HTMLElement>(DRAWN_FIGURES);
  if (!figure || target.closest("a")) return false;
  const drawing = shownDrawing(figure);
  if (!drawing || !(target.closest(".fig-open") || drawing.contains(target))) return false;
  if (!figure.querySelector(".pl-step")) {
    if (figure.matches(".pl")) stopPlayer(figure);
    openDrawings([{ svg: drawing, caption: figure.querySelector("figcaption")?.textContent?.trim() ?? "" }], 0);
    return true;
  }
  stopPlayer(figure);
  const captions = figure.querySelectorAll(".pl-line > span");
  const steps = [...figure.querySelectorAll(".pl-step")].flatMap((step, at) => {
    const svg = stepDrawing(step);
    return svg ? [{ at, svg, caption: captions[at]?.textContent?.trim() ?? "" }] : [];
  });
  openDrawings(steps, steps.findIndex((step) => step.at === playerStep(figure)), (index) => showPlayerStep(figure, steps[index].at));
  return true;
}

export function highlightCodeLineFromHash() {
  const raw = window.location.hash.replace(/^#/, "");
  const match = raw.match(/^L(\d+)$/i);
  if (!match) return;
  const lineNo = match[1];
  document.querySelectorAll<HTMLElement>(".cb .ln.hl-flash").forEach((el) => el.classList.remove("hl-flash"));
  const line = document.querySelector<HTMLElement>(`.cb .ln[data-line="${lineNo}"]`);
  if (!line) return;
  line.classList.add("hl-flash");
  line.scrollIntoView({ block: "center", behavior: "smooth" });
}

/** What scrolls sideways inside an article when it is wider than the column: code, a row of tabs. */
const SIDEWAYS = ".cb pre, .cp-code, .tabs-wrap > .tabs";
/** The same for drawings, tables and display maths, which hold nothing to tab to and so are stops of their own while they scroll. */
const SIDEWAYS_STILL = ".fig-strip, .tbl-x, .fig-table, .comm-matrix-wrap, .math-block";

/**
 * Activate every JS-driven enhancement over a container of backend-rendered HTML:
 * mermaid diagrams, KaTeX math, notes beside their references, code copy buttons,
 * concept tabs, diagram players, `:::explore` sliders, the ticks of `:::steps`, heading anchors and the image lightbox.
 *
 * Scoped to `root` (never the whole document) and returns a cleanup, so it can be
 * re-run safely each time the HTML is replaced — which is what the admin editor's
 * live preview pane needs on every debounced re-render.
 */
export function activateRenderedDoc(root: HTMLElement, options: { runSlug?: string } = {}): () => void {
  // Long code lines scroll sideways, and a scroll region has to be reachable from the keyboard.
  root.querySelectorAll<HTMLElement>("pre:not(.mermaid)").forEach((block) => {
    block.tabIndex = 0;
  });
  // A style rule cannot stop SMIL, so a reader who asked for less motion has each drawing held where it starts.
  if (motionIsReduced()) {
    root.querySelectorAll("svg").forEach((drawing) => drawing.pauseAnimations?.());
  }
  const fading = (blocks: string, focusable: boolean) => [...root.querySelectorAll<HTMLElement>(blocks)].map((block) => fadeEdges(block, "x", focusable));
  const stopFades = [...fading(SIDEWAYS, false), ...fading(SIDEWAYS_STILL, true)];
  const copyBtns = root.querySelectorAll<HTMLButtonElement>(".cb-cp[data-copy]");
  const handleCopy = async (e: Event) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const code = btn.getAttribute("data-copy") ?? "";
    if (!code) return;
    if (!(await copyText(code))) return flashCopied(btn, "Couldn't copy");
    btn.classList.add("ok");
    flashCopied(btn, `${CHECK_SVG}${plural(code.trimEnd().split("\n").length, "line")}`);
    const block = btn.closest(".cb, .cp");
    if (block) lightCopied(block);
    setTimeout(() => btn.classList.remove("ok"), COPIED_MS);
  };
  copyBtns.forEach((btn) => btn.addEventListener("click", handleCopy));

  const deactivateRunnable = activateRunnableBlocks(root, options.runSlug);
  const deactivateTraces = activateTraceBlocks(root);

  const detachPlayers = attachPlayers(root);
  const stopFollowing = attachFollowers(root);

  // Delegated interactivity for directive blocks (concept tabs, drawings).
  // One listener on the root survives async render, and stays isolated from any
  // other activated container on the page.
  const handleDirectiveClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target || e.defaultPrevented || openFigureAt(target)) return;
    const tab = target.closest<HTMLElement>(".tab");
    if (tab) openTab(tab);
  };
  root.addEventListener("click", handleDirectiveClick);

  const tabLists = root.querySelectorAll<HTMLElement>(".tabs-wrap > .tabs");
  const handleTabKey = (e: KeyboardEvent) => onTabListKey(e as KeyboardEvent & { currentTarget: HTMLElement });
  tabLists.forEach((list) => list.addEventListener("keydown", handleTabKey));

  const detachCodeEnds = attachCodeEnds(root);
  const detachCodeToggles = attachCodeToggles(root);
  const detachCodeNumbers = attachCodeNumbers(root);
  const detachDataBlocks = [attachExplores, attachChartCompare, attachMemoryFollow, attachVideos, attachSteps, attachToys].map((attach) => attach(root));
  attachNoteBodies(root);
  const detachNoteControls = attachNoteHovercardControls(root);
  attachHeadingAnchors(root);
  attachImageLightbox(root);
  // Each of these brings its own library, and reading one in takes longer than a frame.
  let stopLoaded = () => {};
  const stopStarting = startCharts(root);
  const callOffLoading = oncePageSettled(() => {
    const stops = [activateCodeProjectsOnDemand(root), drawMermaid(root)];
    stopLoaded = () => stops.forEach((stop) => stop());
    void renderMath(root);
  });

  return () => {
    stopFades.forEach((stop) => stop());
    copyBtns.forEach((btn) => btn.removeEventListener("click", handleCopy));
    deactivateRunnable();
    deactivateTraces();
    detachCodeEnds();
    detachCodeToggles();
    detachCodeNumbers();
    detachDataBlocks.forEach((detach) => detach());
    detachNoteControls();
    root.removeEventListener("click", handleDirectiveClick);
    tabLists.forEach((list) => list.removeEventListener("keydown", handleTabKey));
    detachPlayers();
    stopFollowing();
    callOffLoading();
    stopStarting();
    stopLoaded();
  };
}
