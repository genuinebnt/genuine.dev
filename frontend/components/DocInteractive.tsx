"use client";

import "katex/dist/katex.min.css";
import { attachNoteHovercardControls } from "../lib/noteHovercards";
import { fadeEdges } from "../lib/edgeFade";
import { shownDrawing } from "../lib/figures";
import { openDrawings, openImageLightbox } from "../lib/imageLightbox";
import { activateRunnableBlocks } from "../lib/runnableBlocks";
import { CHECK_SVG, COPIED_MS, flashCopied } from "../lib/copyCheck";
import { attachCodeToggles } from "../lib/codeToggles";
import { attachChartCompare } from "../lib/chartCompare";
import { attachExplores } from "../lib/explore";
import { attachMemoryFollow } from "../lib/memoryFollow";
import { attachVideos } from "../lib/videoBlocks";
import { playerControls, playerStep, showPlayerStep } from "../lib/diagramPlayer";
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
  void import("../lib/codeProject/activate").then(({ activateCodeProjects }) => {
    if (!cancelled) deactivate = activateCodeProjects(root);
  });
  return () => {
    cancelled = true;
    deactivate?.();
  };
}

/**
 * Most posts have no maths, so its JS loads only on the pages that do (Mermaid's too, in `lib/mermaidBlocks.ts`).
 * The CSS import above stays static — Next only supports global CSS imports
 * at module scope, not through a dynamic `import()`.
 */
async function loadKatex(): Promise<typeof import("katex")["default"]> {
  return (await import("katex")).default;
}

async function renderMathBlocks(root: ParentNode) {
  const blocks = Array.from(root.querySelectorAll<HTMLElement>(".math-block[data-math]"));
  const paragraphs = Array.from(root.querySelectorAll<HTMLElement>(".prose p, .panel-prose p")).filter(
    (p) => !p.querySelector(".katex") && (p.innerHTML.includes("$$") || /(?<!\$)\$(?!\$)/.test(p.innerHTML)),
  );
  if (blocks.length === 0 && paragraphs.length === 0) return;
  const katex = await loadKatex();

  blocks.forEach((el) => {
    if (el.dataset.rendered) return;
    const tex = el.textContent?.trim() ?? "";
    if (!tex) return;
    try {
      katex.render(tex, el, { displayMode: true, throwOnError: false });
      el.dataset.rendered = "1";
    } catch {
      /* keep raw text */
    }
  });

  paragraphs.forEach((p) => {
    const html = p.innerHTML;
    let next = html.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex: string) => {
      try {
        return katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false });
      } catch {
        return `$$${tex}$$`;
      }
    });
    next = next.replace(/(?<!\$)\$([^$\n]+?)\$(?!\$)/g, (_, tex: string) => {
      try {
        return katex.renderToString(tex.trim(), { displayMode: false, throwOnError: false });
      } catch {
        return `$${tex}$`;
      }
    });
    if (next !== html) p.innerHTML = next;
  });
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
      try {
        await navigator.clipboard.writeText(url);
        flashCopied(btn, CHECK_SVG);
      } catch {
        window.location.hash = id;
      }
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

/** A figure's drawing, whole or a player's current step. It opens larger in the viewer. */
const DRAWN_FIGURES = ".diagram-wrap, .mermaid-wrap, .pl";

/** Opens the drawing when `target` is its button or the drawing itself. A player opens at its step, paused, with all its steps. */
function openFigureAt(target: HTMLElement, players: ReturnType<typeof playerControls>): boolean {
  const figure = target.closest<HTMLElement>(DRAWN_FIGURES);
  if (!figure || target.closest("a")) return false;
  const drawing = shownDrawing(figure);
  if (!drawing || !(target.closest(".fig-open") || drawing.contains(target))) return false;
  if (!figure.matches(".pl")) {
    openDrawings([{ svg: drawing, caption: figure.querySelector("figcaption")?.textContent?.trim() ?? "" }], 0);
    return true;
  }
  players.stop(figure);
  const captions = figure.querySelectorAll(".pl-line > span");
  const steps = [...figure.querySelectorAll(".pl-step")].flatMap((step, at) => {
    const svg = step.querySelector("svg");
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

/** What scrolls sideways inside an article when it is wider than the column: drawings, code, tables, display maths. */
const SIDEWAYS = ".fig-strip, .cb pre, .cp-code, .tbl-x, .comm-matrix-wrap, .math-block";

/**
 * Activate every JS-driven enhancement over a container of backend-rendered HTML:
 * mermaid diagrams, KaTeX math, notes beside their references, code copy buttons,
 * concept tabs, diagram players, `:::explore` sliders, heading anchors and the image lightbox.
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
  const stopFades = [...root.querySelectorAll<HTMLElement>(SIDEWAYS)].map((block) => fadeEdges(block, "x"));
  const copyBtns = root.querySelectorAll<HTMLButtonElement>(".cb-cp[data-copy]");
  const handleCopy = async (e: Event) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const code = btn.getAttribute("data-copy") ?? "";
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      btn.classList.add("ok");
      flashCopied(btn, `${CHECK_SVG}Copied`);
      setTimeout(() => btn.classList.remove("ok"), COPIED_MS);
    } catch (err) {
      console.error("Failed to copy", err);
    }
  };
  copyBtns.forEach((btn) => btn.addEventListener("click", handleCopy));

  const deactivateRunnable = activateRunnableBlocks(root, options.runSlug);
  const deactivateCodeProjects = activateCodeProjectsOnDemand(root);
  const deactivateTraces = activateTraceBlocks(root);

  const players = playerControls();

  // Delegated interactivity for directive blocks (concept tabs, players).
  // One listener on the root survives async render, and stays isolated from any
  // other activated container on the page.
  const handleDirectiveClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target || openFigureAt(target, players)) return;
    const tab = target.closest<HTMLElement>(".tab");
    if (tab) {
      const wrap = tab.closest(".tabs-wrap");
      if (!wrap) return;
      const allTabs = Array.from(wrap.querySelectorAll<HTMLElement>(".tab"));
      const index = allTabs.indexOf(tab);
      if (index === -1) return;
      allTabs.forEach((t) => {
        t.classList.toggle("active", t === tab);
        t.setAttribute("aria-selected", String(t === tab));
        t.tabIndex = t === tab ? 0 : -1;
      });
      const panels = wrap.querySelectorAll(".tab-panel");
      panels.forEach((p) => p.classList.remove("active"));
      panels[index]?.classList.add("active");
      return;
    }
    const control = target.closest<HTMLElement>(".pl-back, .pl-next, .pl-play, .pl-restart, .pl-tick");
    const player = control?.closest<HTMLElement>(".pl");
    if (control && player) {
      if (control.classList.contains("pl-play")) {
        players.toggle(player);
        return;
      }
      players.stop(player);
      const at = playerStep(player);
      if (control.classList.contains("pl-back")) showPlayerStep(player, at - 1);
      else if (control.classList.contains("pl-next")) showPlayerStep(player, at + 1);
      else if (control.classList.contains("pl-restart")) showPlayerStep(player, 0);
      else showPlayerStep(player, Number(control.dataset.index));
    }
  };
  root.addEventListener("click", handleDirectiveClick);

  const tabLists = root.querySelectorAll<HTMLElement>(".tabs-wrap > .tabs");
  const handleTabKey = (e: KeyboardEvent) => onTabListKey(e as KeyboardEvent & { currentTarget: HTMLElement });
  tabLists.forEach((list) => list.addEventListener("keydown", handleTabKey));

  // Keys for a focused player — scoped to the figure itself (tabindex="0" on the
  // server-rendered markup) so they never fire from a key pressed anywhere else.
  const handleDirectiveKeydown = (e: KeyboardEvent) => {
    const player = (e.target as HTMLElement | null)?.closest<HTMLElement>(".pl");
    if (!player || e.target !== player) return;
    if (e.key === " ") {
      e.preventDefault();
      players.toggle(player);
      return;
    }
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    players.stop(player);
    showPlayerStep(player, playerStep(player) + (e.key === "ArrowRight" ? 1 : -1));
  };
  root.addEventListener("keydown", handleDirectiveKeydown);

  const detachCodeToggles = attachCodeToggles(root);
  const detachDataBlocks = [attachExplores, attachChartCompare, attachMemoryFollow, attachVideos].map((attach) => attach(root));
  attachNoteBodies(root);
  const detachNoteControls = attachNoteHovercardControls(root);
  attachHeadingAnchors(root);
  attachImageLightbox(root);
  const stopMermaid = drawMermaid(root);
  void renderMathBlocks(root);

  return () => {
    stopFades.forEach((stop) => stop());
    copyBtns.forEach((btn) => btn.removeEventListener("click", handleCopy));
    deactivateRunnable();
    deactivateCodeProjects();
    deactivateTraces();
    detachCodeToggles();
    detachDataBlocks.forEach((detach) => detach());
    detachNoteControls();
    root.removeEventListener("click", handleDirectiveClick);
    root.removeEventListener("keydown", handleDirectiveKeydown);
    tabLists.forEach((list) => list.removeEventListener("keydown", handleTabKey));
    players.stopAll();
    stopMermaid();
  };
}
