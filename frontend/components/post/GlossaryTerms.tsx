"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { IndexDocument } from "../../lib/api";
import { loadGlossary, splitByTerms, termMatcher, type GlossaryTerm } from "../../lib/glossary";
import { publishedPages, wikiPageFor } from "../../lib/linkPreview";
import { oncePageSettled } from "../../lib/pageSettled";
import { placeCard } from "../../lib/placement";

const OPEN_DELAY_MS = 280;
const CLOSE_DELAY_MS = 160;
/** Prose only: code, links, headings and the reader's own marks are left as they are. */
const SKIP = "a, code, pre, button, script, style, h1, h2, h3, h4, h5, h6, .hl, .gl-term, .dw, svg, math";

/** Wraps the first appearance of each term in `root` in a `.gl-term` span; returns how to undo it. */
function markTerms(root: HTMLElement, terms: GlossaryTerm[]): () => void {
  const matcher = termMatcher(terms);
  if (!matcher) return () => undefined;
  const seen = new Set<string>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const texts: Text[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node as Text);

  const marks: HTMLElement[] = [];
  for (const text of texts) {
    const parts = splitByTerms(text.data, matcher, seen);
    if (!parts.some((part) => part.term)) continue;
    const fragment = document.createDocumentFragment();
    for (const part of parts) {
      if (!part.term) {
        fragment.append(part.text);
        continue;
      }
      const mark = document.createElement("span");
      mark.className = "gl-term";
      mark.tabIndex = 0;
      mark.dataset.term = part.term;
      mark.textContent = part.text;
      marks.push(mark);
      fragment.append(mark);
    }
    text.replaceWith(fragment);
  }
  return () => {
    for (const mark of marks) {
      const parent = mark.parentNode;
      mark.replaceWith(document.createTextNode(mark.textContent ?? ""));
      parent?.normalize();
    }
  };
}

type Shown = { entry: GlossaryTerm; mark: HTMLElement; wiki: IndexDocument | null };

/**
 * Glossary hovercards (Extras board): a term defined in the glossary is dotted where it first
 * appears, and resting on it shows its definition and how many posts use it.
 */
export function GlossaryTerms({ rootRef, html }: { rootRef: RefObject<HTMLElement | null>; html: string }) {
  const [terms, setTerms] = useState<GlossaryTerm[]>([]);
  const [shown, setShown] = useState<Shown | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef(0);
  const closeTimer = useRef(0);

  useEffect(() => {
    let live = true;
    void loadGlossary().then((loaded) => oncePageSettled(() => live && setTerms(loaded)));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || terms.length === 0) return;
    const unmark = markTerms(root, terms);
    const byKey = new Map(terms.map((entry) => [entry.term.toLowerCase(), entry]));

    const cancel = () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    };
    const markOf = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>(".gl-term") : null;
    const show = async (mark: HTMLElement, toggle = false) => {
      const entry = byKey.get(mark.dataset.term ?? "");
      if (!entry) return;
      const wiki = wikiPageFor(entry.term, await publishedPages());
      setPlace(null);
      setShown((current) => (toggle && current?.mark === mark ? null : { entry, mark, wiki }));
    };
    const open = (mark: HTMLElement) => {
      cancel();
      openTimer.current = window.setTimeout(() => void show(mark), OPEN_DELAY_MS);
    };
    const close = () => {
      cancel();
      closeTimer.current = window.setTimeout(() => setShown(null), CLOSE_DELAY_MS);
    };
    const onOver = (e: Event) => {
      const mark = markOf(e.target);
      if (mark) open(mark);
    };
    const onOut = (e: Event) => {
      if (markOf(e.target)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      cancel();
      setShown(null);
    };

    // Without hover, a tap opens the card and a tap anywhere else (or Esc) closes it.
    const touch = window.matchMedia("(hover: none)").matches;
    const onTap = (e: MouseEvent) => {
      const mark = markOf(e.target);
      if (!mark || !byKey.has(mark.dataset.term ?? "")) return;
      void show(mark, true);
    };
    const onOutsideTap = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!markOf(target) && !target?.closest(".hc")) setShown(null);
    };

    if (touch) {
      root.addEventListener("click", onTap);
      document.addEventListener("pointerdown", onOutsideTap);
    } else {
      root.addEventListener("pointerover", onOver);
      root.addEventListener("pointerout", onOut);
      root.addEventListener("focusin", onOver);
      root.addEventListener("focusout", onOut);
      window.addEventListener("scroll", close, { passive: true });
    }
    window.addEventListener("keydown", onKey);
    return () => {
      cancel();
      unmark();
      root.removeEventListener("click", onTap);
      document.removeEventListener("pointerdown", onOutsideTap);
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerout", onOut);
      root.removeEventListener("focusin", onOver);
      root.removeEventListener("focusout", onOut);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
    };
  }, [rootRef, terms, html]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!shown || !card) return;
    setPlace(
      placeCard(
        shown.mark.getBoundingClientRect(),
        { width: card.offsetWidth, height: card.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      ),
    );
  }, [shown]);

  if (!shown) return null;
  const { entry, wiki } = shown;
  return createPortal(
    <div
      ref={cardRef}
      className="hc hc-gl"
      data-tile="glossary-card"
      role="tooltip"
      style={{ top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" }}
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={() => setShown(null)}
    >
      <span className="hc-k">
        {wiki ? "Wiki" : "Glossary"} · {entry.term}
      </span>
      <span className="hc-def">{entry.definition}</span>
      <Link className="hc-open" href={wiki?.href ?? `/glossary#${entry.id}`}>
        {wiki ? "Open in wiki →" : "Open in glossary →"}
      </Link>
    </div>,
    document.body,
  );
}
