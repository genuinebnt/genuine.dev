"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { fetchGlossary, splitByTerms, termMatcher, usedInLabel, type GlossaryTerm } from "../../lib/glossary";
import { placeCard } from "../../lib/placement";

const OPEN_DELAY_MS = 280;
const CLOSE_DELAY_MS = 160;
/** Prose only: code, links, headings and the reader's own marks are left as they are. */
const SKIP = "a, code, pre, button, script, style, h1, h2, h3, h4, h5, h6, .hl, .gl-term, svg, math";

// One copy per visit: the glossary only changes when the owner edits it.
let glossary: Promise<GlossaryTerm[]> | null = null;
const loadGlossary = () => (glossary ??= fetchGlossary());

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

type Shown = { entry: GlossaryTerm; mark: HTMLElement };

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
    void loadGlossary().then((loaded) => live && setTerms(loaded));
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
    const open = (mark: HTMLElement) => {
      cancel();
      openTimer.current = window.setTimeout(() => {
        const entry = byKey.get(mark.dataset.term ?? "");
        if (!entry) return;
        setPlace(null);
        setShown({ entry, mark });
      }, OPEN_DELAY_MS);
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

    root.addEventListener("pointerover", onOver);
    root.addEventListener("pointerout", onOut);
    root.addEventListener("focusin", onOver);
    root.addEventListener("focusout", onOut);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { passive: true });
    return () => {
      cancel();
      unmark();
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
  return createPortal(
    <div
      ref={cardRef}
      className="hc"
      role="tooltip"
      style={{ "--c": "var(--vio)", top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties}
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={() => setShown(null)}
    >
      <span className="k-tp">glossary</span>
      <h5>{shown.entry.term}</h5>
      <p>{shown.entry.definition}</p>
      <div className="k-chips">
        <Link className="k-chip sm" href={`/glossary#${shown.entry.id}`}>
          {usedInLabel(shown.entry.used_in)}
        </Link>
      </div>
    </div>,
    document.body,
  );
}
