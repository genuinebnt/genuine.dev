"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { figureId, figureToPin, splitFigureRefs, type FigureBox } from "../../lib/figures";
import { placeCard } from "../../lib/placement";

const OPEN_DELAY_MS = 200;
const CLOSE_DELAY_MS = 160;
const SKIP = "a, code, pre, button, figcaption, h1, h2, h3, h4, h5, h6, svg, math, .gl-term";

/** Numbers the captioned diagrams and turns each "Figure n" in the prose into a link to its figure. */
function markFigures(root: HTMLElement): { count: number; undo: () => void } {
  const figures = [...root.querySelectorAll<HTMLElement>("figure[data-figure]")];
  figures.forEach((figure, i) => {
    figure.id = figureId(i + 1);
    figure.dataset.n = String(i + 1);
    const caption = figure.querySelector<HTMLElement>("figcaption");
    if (caption) caption.dataset.n = String(i + 1);
  });
  if (figures.length === 0) return { count: 0, undo: () => undefined };

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);

  const links: HTMLAnchorElement[] = [];
  for (const text of texts) {
    const parts = splitFigureRefs(text.data, figures.length);
    if (!parts.some((part) => part.figure)) continue;
    const fragment = document.createDocumentFragment();
    for (const part of parts) {
      if (!part.figure) {
        fragment.append(part.text);
        continue;
      }
      const link = document.createElement("a");
      link.className = "fig-ref";
      link.href = `#${figureId(part.figure)}`;
      link.textContent = part.text;
      links.push(link);
      fragment.append(link);
    }
    text.replaceWith(fragment);
  }
  return {
    count: figures.length,
    undo: () => {
      for (const link of links) {
        const parent = link.parentNode;
        link.replaceWith(document.createTextNode(link.textContent ?? ""));
        parent?.normalize();
      }
    },
  };
}

type Shown = { figure: HTMLElement; link: HTMLElement };

/** How far below the reading line a mention still counts as being read. */
const ZONE_FRACTION = 0.45;

/**
 * Numbered figures (board 26, M181): a diagram with a caption is "Figure 3 · The CAS loop", and "Figure 3" in the
 * text links to it and shows it in a small card on hover or focus.
 */
export function FigureRefs({ rootRef, html }: { rootRef: RefObject<HTMLElement | null>; html: string }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [pinned, setPinned] = useState<HTMLElement | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef(0);
  const closeTimer = useRef(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const { count, undo } = markFigures(root);
    if (count === 0) return;
    const cancel = () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    };
    const refOf = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLAnchorElement>("a.fig-ref") : null;
    const open = (link: HTMLAnchorElement) => {
      cancel();
      openTimer.current = window.setTimeout(() => {
        const figure = root.querySelector<HTMLElement>(link.hash);
        if (!figure) return;
        setPlace(null);
        setShown({ figure, link });
      }, OPEN_DELAY_MS);
    };
    const close = () => {
      cancel();
      closeTimer.current = window.setTimeout(() => setShown(null), CLOSE_DELAY_MS);
    };
    const onOver = (e: Event) => {
      const link = refOf(e.target);
      if (link) open(link);
    };
    const onOut = (e: Event) => {
      if (refOf(e.target)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      cancel();
      setShown(null);
    };
    root.addEventListener("pointerover", onOver);
    root.addEventListener("pointerout", onOut);
    root.addEventListener("focusin", onOver);
    root.addEventListener("focusout", onOut);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      cancel();
      undo();
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerout", onOut);
      root.removeEventListener("focusin", onOver);
      root.removeEventListener("focusout", onOut);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
    };
  }, [rootRef, html]);

  // M264: while a paragraph that names a figure is being read and the figure is out of view, it stays in view.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const figures = [...root.querySelectorAll<HTMLElement>("figure[data-figure]")];
      if (figures.length === 0) return;
      const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
      const mentions = [...root.querySelectorAll<HTMLAnchorElement>("a.fig-ref")].map((link) => ({
        n: Number(link.hash.replace("#figure-", "")),
        top: link.getBoundingClientRect().top,
      }));
      const boxes: FigureBox[] = figures.map((figure) => {
        const rect = figure.getBoundingClientRect();
        return { n: Number(figure.dataset.n), top: rect.top, bottom: rect.bottom };
      });
      const n = figureToPin(mentions, boxes, window.innerHeight, nav + 24, window.innerHeight * ZONE_FRACTION + nav);
      const next = n === null ? null : (figures.find((f) => f.dataset.n === String(n)) ?? null);
      setPinned((current) => (current === next ? current : next));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      setPinned(null);
    };
  }, [rootRef, html]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!shown || !card) return;
    setPlace(
      placeCard(
        shown.link.getBoundingClientRect(),
        { width: card.offsetWidth, height: card.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [shown]);

  const pin = pinned
    ? createPortal(
        <button
          type="button"
          className="fig-pin"
          aria-label={`Figure ${pinned.dataset.n}, ${pinned.querySelector("figcaption")?.textContent ?? ""}: show in the text`}
          onClick={() => pinned.scrollIntoView({ block: "center" })}
        >
          <span className="hc-dg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: pinned.querySelector("svg")?.outerHTML ?? "" }} />
          <span className="hc-meta">
            Figure {pinned.dataset.n} · {pinned.querySelector("figcaption")?.textContent}
          </span>
        </button>,
        document.body,
      )
    : null;
  if (!shown) return pin;
  const drawing = shown.figure.querySelector("svg")?.outerHTML ?? "";
  const caption = shown.figure.querySelector("figcaption")?.textContent ?? "";
  return (
    <>
      {pin}
      {createPortal(
    <div
      ref={cardRef}
      className="hc hc-fig"
      data-tile="figure-card"
      style={{ top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" }}
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={() => setShown(null)}
    >
      <span className="hc-dg" aria-hidden="true" dangerouslySetInnerHTML={{ __html: drawing }} />
      <span className="hc-meta">
        Figure {shown.figure.dataset.n} · {caption}
      </span>
    </div>,
    document.body,
      )}
    </>
  );
}
