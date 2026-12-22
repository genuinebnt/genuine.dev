"use client";

import { useEffect } from "react";
import type { default as Mermaid } from "mermaid";
import "katex/dist/katex.min.css";
import { attachNoteHovercardControls } from "../lib/noteHovercards";
import { fadeEdges } from "../lib/edgeFade";
import { openDrawing, openImageLightbox } from "../lib/imageLightbox";
import { findScrollRoot, scrollToHashTarget } from "../lib/scrollRoot";
import { activateRunnableBlocks } from "../lib/runnableBlocks";
import { CHECK_SVG, COPIED_MS, flashCopied } from "../lib/copyCheck";
import { attachCodeToggles } from "../lib/codeToggles";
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
 * Both libraries are only needed on pages that actually contain a mermaid
 * diagram or a math block — most posts have neither. Loading them eagerly
 * for every article would ship their (non-trivial) JS to every reader;
 * dynamic `import()` defers that cost to the pages that actually use them.
 * The CSS import above stays static — Next only supports global CSS imports
 * at module scope, not through a dynamic `import()`.
 */
async function loadMermaid(): Promise<typeof Mermaid> {
  return (await import("mermaid")).default;
}

async function loadKatex(): Promise<typeof import("katex")["default"]> {
  return (await import("katex")).default;
}

/**
 * Configure Mermaid to render in the app's own palette + mono font instead of its
 * default theme, so diagrams blend into posts. Re-read on every render so the current
 * theme + per-post topic accent are picked up (e.g. after client-side navigation).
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

// `mermaid.run()` isn't safely reentrant — an overlapping call started before
// a prior one settles can silently no-op instead of throwing. The published
// page only ever calls this once per mount, so it never hits this; the
// editor's split-mode preview re-renders on every debounced keystroke and
// can easily fire a second call while the first is still in flight. Chaining
// every call onto one module-level promise serializes them without the
// caller needing to know or care that another render is in progress.
let mermaidQueue: Promise<void> = Promise.resolve();

async function renderMermaidBlocks(root: ParentNode) {
  const blocks = root.querySelectorAll<HTMLElement>("pre.mermaid");
  if (blocks.length === 0) return;
  const mermaid = await loadMermaid();
  configureMermaid(mermaid);
  const nodes = Array.from(blocks);
  mermaidQueue = mermaidQueue.then(async () => {
    try {
      await mermaid.run({ nodes });
    } catch (err) {
      console.error("Mermaid render failed", err);
    }
  });
  await mermaidQueue;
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
    note.innerHTML = `<b>${link.textContent ?? ""}</b>${body}`;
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

/** A figure's drawing, whole or a player's current step. On a phone it is too small to read in place, so it opens in the viewer. */
const DRAWN_FIGURES = ".diagram-wrap, .mermaid-wrap, .pl-stage";

const EXPAND_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9"/></svg>';

/** Puts the button that opens the drawing on each figure; the stylesheet shows it where it is needed. */
function attachDrawingButtons(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>(DRAWN_FIGURES).forEach((figure) => {
    if (figure.querySelector(":scope > .fig-open")) return;
    const open = document.createElement("button");
    open.type = "button";
    open.className = "fig-open";
    open.setAttribute("aria-label", "Open the diagram larger");
    open.innerHTML = EXPAND_SVG;
    figure.append(open);
  });
}

/** Opens the drawing when `target` is its button, or the drawing itself where that button shows. */
function openFigureAt(target: HTMLElement): boolean {
  const figure = target.closest<HTMLElement>(DRAWN_FIGURES);
  const button = figure?.querySelector<HTMLElement>(":scope > .fig-open");
  if (!figure || !button || button.offsetParent === null || target.closest("a")) return false;
  const drawing = figure.querySelector<SVGSVGElement>(".pl-step.on svg, :scope > svg, .mermaid svg");
  if (!drawing || !(button.contains(target) || drawing.contains(target))) return false;
  const step = drawing.closest<HTMLElement>(".pl-step");
  openDrawing(drawing, (step?.dataset.say ?? figure.querySelector("figcaption")?.textContent ?? "").trim());
  return true;
}

/** How long the player holds each step while playing. */
const PLAYER_STEP_MS = 1600;

/** The step a `:::diagram-sequence` player is showing. */
function playerStep(player: HTMLElement): number {
  return Number(player.querySelector(".pl-step.on")?.getAttribute("data-index") ?? 0);
}

/** Shows step `nextIndex` (clamped) of a player: the stage, the caption line, the
 *  counter, the ticks and the Back/Next buttons all follow. */
function showPlayerStep(player: HTMLElement, nextIndex: number) {
  const steps = Array.from(player.querySelectorAll<HTMLElement>(".pl-step"));
  if (steps.length === 0) return;
  const at = Math.max(0, Math.min(nextIndex, steps.length - 1));
  steps.forEach((step, i) => step.classList.toggle("on", i === at));
  player.querySelectorAll<HTMLElement>(".pl-tick").forEach((tick, i) => {
    tick.classList.toggle("past", i < at);
    tick.classList.toggle("now", i === at);
  });
  const say = player.querySelector<HTMLElement>(".pl-say");
  if (say) {
    say.querySelector("b")!.textContent = `STEP ${at + 1}`;
    say.querySelector("span")!.textContent = steps[at].dataset.say ?? "";
    // Replays the caption's rise each step.
    say.style.animation = "none";
    void say.offsetWidth;
    say.style.animation = "";
  }
  const counter = player.querySelector<HTMLElement>(".pl-ctl .n");
  if (counter) counter.textContent = `step ${at + 1} of ${steps.length}`;
  player.querySelector<HTMLButtonElement>(".pl-back")!.disabled = at === 0;
  player.querySelector<HTMLButtonElement>(".pl-next")!.disabled = at === steps.length - 1;
}

/** Play and pause, per player; a running timer is kept so pausing or leaving stops it. */
function playerControls() {
  const timers = new Map<HTMLElement, number>();

  function setPlayLabel(player: HTMLElement, playing: boolean) {
    const play = player.querySelector<HTMLButtonElement>(".pl-play");
    if (!play) return;
    play.textContent = playing ? "Pause" : "Play";
    play.classList.toggle("on", playing);
  }

  function stop(player: HTMLElement) {
    const timer = timers.get(player);
    if (timer !== undefined) window.clearInterval(timer);
    timers.delete(player);
    setPlayLabel(player, false);
  }

  function play(player: HTMLElement) {
    const last = Number(player.dataset.count ?? 1) - 1;
    if (playerStep(player) >= last) showPlayerStep(player, 0);
    setPlayLabel(player, true);
    timers.set(
      player,
      window.setInterval(() => {
        const at = playerStep(player);
        if (at >= last) stop(player);
        else showPlayerStep(player, at + 1);
      }, PLAYER_STEP_MS),
    );
  }

  return {
    toggle: (player: HTMLElement) => (timers.has(player) ? stop(player) : play(player)),
    stop,
    stopAll: () => [...timers.keys()].forEach(stop),
  };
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

/** What scrolls sideways inside an article when it is wider than the column: code, tables, display maths. */
const SIDEWAYS = ".cb pre, .tbl-x, .comm-matrix-wrap, .math-block";

/**
 * Activate every JS-driven enhancement over a container of backend-rendered HTML:
 * mermaid diagrams, KaTeX math, notes beside their references, code copy buttons,
 * accordion/tab directives, diagram players, heading anchors and the image lightbox.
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

  // Delegated interactivity for directive blocks (accordion phases, concept tabs, players).
  // One listener on the root survives async render, and stays isolated from any
  // other activated container on the page.
  const handleDirectiveClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target || openFigureAt(target)) return;
    const header = target.closest(".phase-header");
    if (header) {
      header.closest(".phase")?.classList.toggle("open");
      return;
    }
    const tab = target.closest<HTMLElement>(".tab");
    if (tab) {
      const wrap = tab.closest(".tabs-wrap");
      if (!wrap) return;
      const allTabs = Array.from(wrap.querySelectorAll(".tab"));
      const index = allTabs.indexOf(tab);
      if (index === -1) return;
      allTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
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
  attachNoteBodies(root);
  const detachNoteControls = attachNoteHovercardControls(root);
  attachHeadingAnchors(root);
  attachImageLightbox(root);
  attachDrawingButtons(root);
  void renderMermaidBlocks(root);
  void renderMathBlocks(root);

  return () => {
    stopFades.forEach((stop) => stop());
    copyBtns.forEach((btn) => btn.removeEventListener("click", handleCopy));
    deactivateRunnable();
    deactivateCodeProjects();
    deactivateTraces();
    detachCodeToggles();
    detachNoteControls();
    root.removeEventListener("click", handleDirectiveClick);
    root.removeEventListener("keydown", handleDirectiveKeydown);
    players.stopAll();
  };
}

/**
 * Attaches client-side interactivity to server-rendered markdown HTML.
 */
export function DocInteractive() {
  useEffect(() => {
    const readingTarget = document.getElementById("reading-target");
    const proseRoot = readingTarget ?? document.querySelector<HTMLElement>(
      ".article-col, .uses-body, .now-body, .article, .article-solo .article",
    );

    const deactivate = proseRoot ? activateRenderedDoc(proseRoot) : undefined;
    if (proseRoot) highlightCodeLineFromHash();

    const onHash = () => highlightCodeLineFromHash();
    window.addEventListener("hashchange", onHash);

    if (!proseRoot) {
      return () => {
        deactivate?.();
        window.removeEventListener("hashchange", onHash);
      };
    }

    const scrollRoot = findScrollRoot(proseRoot);
    const observerRoot: Element | null = scrollRoot === window ? null : (scrollRoot as HTMLElement);
    const headings = proseRoot.querySelectorAll<HTMLElement>(".prose h2, .prose h3, h2, h3");
    const tocLinks = document.querySelectorAll<HTMLAnchorElement>(".toc a, .toc-link");

    const headingId = (h: HTMLElement) => h.querySelector("a[id]")?.id ?? h.id;

    const setCurrentLink = (id: string) => {
      tocLinks.forEach((link) => {
        link.classList.remove("cur", "active", "toc-cur");
        if (link.getAttribute("href") === `#${id}`) link.classList.add("cur", "toc-cur");
      });
    };

    const handleTocClick = (e: Event) => {
      const link = e.currentTarget as HTMLAnchorElement;
      const href = link.getAttribute("href");
      if (!href?.startsWith("#")) return;
      const target = document.getElementById(href.slice(1));
      if (!target) return;
      if (scrollRoot !== window) {
        e.preventDefault();
        scrollToHashTarget(scrollRoot, target);
        setCurrentLink(target.id);
      }
    };
    tocLinks.forEach((link) => link.addEventListener("click", handleTocClick));

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length === 0) return;
        const current = visible.reduce((best, entry) =>
          entry.boundingClientRect.top < best.boundingClientRect.top ? entry : best,
        );
        const id = headingId(current.target as HTMLElement);
        if (id) setCurrentLink(id);
      },
      { root: observerRoot, rootMargin: "-12% 0px -75% 0px", threshold: 0 },
    );
    headings.forEach((h) => observer.observe(h));

    return () => {
      deactivate?.();
      tocLinks.forEach((link) => link.removeEventListener("click", handleTocClick));
      observer.disconnect();
      window.removeEventListener("hashchange", onHash);
    };
  }, []);

  return null;
}
