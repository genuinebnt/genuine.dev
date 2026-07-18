"use client";

import { useEffect } from "react";
import type { default as Mermaid } from "mermaid";
import "katex/dist/katex.min.css";
import { findScrollRoot, scrollToHashTarget } from "../lib/scrollRoot";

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
  const surface = v("--surface", "#13161b");
  const surface2 = v("--surface2", "#1a1e25");
  const border = v("--border2", "#2e3540");
  const text = v("--text", "#e2e6ee");
  const muted = v("--muted", "#6b7280");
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
 * Turn comrak's footnotes into Tufte-style sidenotes: each `[^n]` reference becomes a
 * numbered marker plus a note that sits in the reading column's right margin (wide
 * screens) or expands inline when the marker is clicked (narrow). The bottom
 * `<section class="footnotes">` is removed once its content has been hoisted.
 */
function transformFootnotesToSidenotes(root: HTMLElement) {
  const section = root.querySelector<HTMLElement>("section.footnotes");
  if (!section) return;

  // Note bodies keyed by their `fn-*` id, minus the back-reference arrow.
  const notes = new Map<string, string>();
  section.querySelectorAll<HTMLLIElement>("li[id]").forEach((li) => {
    const clone = li.cloneNode(true) as HTMLElement;
    clone.querySelectorAll("a.footnote-backref").forEach((a) => a.remove());
    // A sidenote is inline content, so unwrap the single wrapping <p>.
    const paragraph = clone.querySelector("p");
    notes.set(li.id, (paragraph ?? clone).innerHTML.trim());
  });

  let converted = 0;
  root.querySelectorAll<HTMLElement>("sup.footnote-ref").forEach((sup) => {
    const href = sup.querySelector("a")?.getAttribute("href") ?? "";
    const body = notes.get(href.replace(/^#/, ""));
    if (!body) return;
    converted += 1;
    const number = converted;
    const id = `sn-${number}`;

    const marker = document.createElement("label");
    marker.className = "sn-ref";
    marker.setAttribute("for", id);
    marker.textContent = String(number);

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.id = id;
    toggle.className = "sn-toggle";

    const note = document.createElement("span");
    note.className = "sidenote";
    note.innerHTML = `<span class="sn-num">${number}</span>${body}`;

    const fragment = document.createDocumentFragment();
    fragment.append(marker, toggle, note);
    sup.replaceWith(fragment);
  });

  if (converted === 0) return;
  section.remove();
  root.classList.add("has-sidenotes");
}

function attachHeadingAnchors(proseRoot: HTMLElement) {
  const headings = proseRoot.querySelectorAll<HTMLElement>("h2, h3, h4");
  headings.forEach((h) => {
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
        btn.textContent = "✓";
        setTimeout(() => {
          btn.textContent = "#";
        }, 1500);
      } catch {
        window.location.hash = id;
      }
    });
    h.classList.add("has-anchor");
    h.appendChild(btn);
  });
}

function attachImageLightbox(proseRoot: HTMLElement) {
  proseRoot.querySelectorAll<HTMLImageElement>(".prose img, .panel-prose img").forEach((img) => {
    if (img.closest(".code, .mermaid-wrap")) return;
    img.style.cursor = "zoom-in";
    img.addEventListener("click", () => {
      const overlay = document.createElement("div");
      overlay.className = "img-lightbox";
      overlay.innerHTML = `<img src="${img.src}" alt="${img.alt || ""}" />`;
      overlay.addEventListener("click", () => overlay.remove());
      document.body.appendChild(overlay);
      document.body.classList.add("lightbox-open");
      overlay.addEventListener("click", () => document.body.classList.remove("lightbox-open"), { once: true });
    });
  });
}

/** Pages a `:::diagram-sequence` to `nextIndex` (clamped), updating the active
 *  step, the counter text, and the prev/next buttons' disabled state. */
function setActiveDiagramStep(wrap: HTMLElement, nextIndex: number) {
  const steps = Array.from(wrap.querySelectorAll<HTMLElement>(".diagram-seq-step"));
  if (steps.length === 0) return;
  const clamped = Math.max(0, Math.min(nextIndex, steps.length - 1));
  steps.forEach((s, i) => s.classList.toggle("active", i === clamped));
  const counter = wrap.querySelector<HTMLElement>(".diagram-seq-counter");
  if (counter) counter.textContent = `${clamped + 1} / ${steps.length}`;
  const prev = wrap.querySelector<HTMLButtonElement>(".diagram-seq-prev");
  if (prev) prev.disabled = clamped === 0;
  const next = wrap.querySelector<HTMLButtonElement>(".diagram-seq-next");
  if (next) next.disabled = clamped === steps.length - 1;
}

function highlightCodeLineFromHash() {
  const raw = window.location.hash.replace(/^#/, "");
  const match = raw.match(/^L(\d+)$/i);
  if (!match) return;
  const lineNo = match[1];
  document.querySelectorAll<HTMLElement>(".code-line.hl-flash").forEach((el) => el.classList.remove("hl-flash"));
  const line = document.querySelector<HTMLElement>(`.code-line[data-line="${lineNo}"]`);
  if (!line) return;
  line.classList.add("hl-flash");
  line.scrollIntoView({ block: "center", behavior: "smooth" });
}

/**
 * Activate every JS-driven enhancement over a container of backend-rendered HTML:
 * mermaid diagrams, KaTeX math, footnote→sidenote hoisting, code copy buttons,
 * accordion/tab directives, heading anchors and the image lightbox.
 *
 * Scoped to `root` (never the whole document) and returns a cleanup, so it can be
 * re-run safely each time the HTML is replaced — which is what the admin editor's
 * live preview pane needs on every debounced re-render.
 */
export function activateRenderedDoc(root: HTMLElement): () => void {
  const copyBtns = root.querySelectorAll<HTMLButtonElement>(".ccopy");
  const handleCopy = async (e: Event) => {
    const btn = e.currentTarget as HTMLButtonElement;
    const code = btn.getAttribute("data-copy") ?? "";
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      const originalText = btn.innerText;
      btn.innerText = "copied!";
      btn.classList.add("is-copied");
      setTimeout(() => {
        btn.innerText = originalText;
        btn.classList.remove("is-copied");
      }, 2000);
    } catch (err) {
      console.error("Failed to copy", err);
    }
  };
  copyBtns.forEach((btn) => btn.addEventListener("click", handleCopy));

  // Delegated interactivity for directive blocks (accordion phases, concept tabs).
  // One listener on the root survives async render, and stays isolated from any
  // other activated container on the page.
  const handleDirectiveClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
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
    const navButton = target.closest<HTMLElement>(".diagram-seq-prev, .diagram-seq-next");
    if (navButton) {
      const wrap = navButton.closest<HTMLElement>(".diagram-seq-wrap");
      if (!wrap) return;
      const current = wrap.querySelector(".diagram-seq-step.active");
      const currentIndex = current ? Number(current.getAttribute("data-index")) : 0;
      const delta = navButton.classList.contains("diagram-seq-next") ? 1 : -1;
      setActiveDiagramStep(wrap, currentIndex + delta);
    }
  };
  root.addEventListener("click", handleDirectiveClick);

  // Arrow-key paging for a focused diagram sequence — scoped to the wrapper
  // itself (tabindex="0" on the server-rendered markup) so this never fires
  // from an arrow key pressed anywhere else on the page.
  const handleDirectiveKeydown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const wrap = (e.target as HTMLElement | null)?.closest<HTMLElement>(".diagram-seq-wrap");
    if (!wrap) return;
    const current = wrap.querySelector(".diagram-seq-step.active");
    const currentIndex = current ? Number(current.getAttribute("data-index")) : 0;
    setActiveDiagramStep(wrap, currentIndex + (e.key === "ArrowRight" ? 1 : -1));
  };
  root.addEventListener("keydown", handleDirectiveKeydown);

  transformFootnotesToSidenotes(root);
  attachHeadingAnchors(root);
  attachImageLightbox(root);
  void renderMermaidBlocks(root);
  void renderMathBlocks(root);

  return () => {
    copyBtns.forEach((btn) => btn.removeEventListener("click", handleCopy));
    root.removeEventListener("click", handleDirectiveClick);
    root.removeEventListener("keydown", handleDirectiveKeydown);
  };
}

/**
 * Attaches client-side interactivity to server-rendered markdown HTML.
 */
export function DocInteractive() {
  useEffect(() => {
    const readingTarget = document.getElementById("reading-target");
    const proseRoot = readingTarget ?? document.querySelector<HTMLElement>(
      ".article-col, .about-body, .uses-body, .now-body, .article, .article-solo .article",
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
