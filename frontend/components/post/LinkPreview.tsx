"use client";

import { SmoothFill } from "../SmoothFill";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { getSearchIndex, type IndexDocument } from "../../lib/api";
import { previewTarget } from "../../lib/linkPreview";
import { placeCard } from "../../lib/placement";
import { readProgress } from "../../lib/readHistory";
import { topicColor } from "../../lib/topic";

/** Long enough that sweeping the pointer across a paragraph opens nothing. */
const OPEN_DELAY_MS = 280;
/** Time to cross the gap from the link into the card. */
const CLOSE_DELAY_MS = 160;

// One copy of the published pages per visit; the server answers 304 until something is published.
let pages: Promise<Map<string, IndexDocument>> | null = null;
function publishedPages(): Promise<Map<string, IndexDocument>> {
  pages ??= getSearchIndex().then(
    (index) => new Map(index.documents.map((doc) => [doc.href, doc])),
    () => {
      pages = null;
      return new Map();
    },
  );
  return pages;
}

type Shown = { doc: IndexDocument; link: HTMLAnchorElement };

/**
 * Hover previews (Extras board): resting on a link to another page of the site — a link,
 * a wikilink — shows that page's card: topic, kind and length, title, summary, and how far
 * this reader got. Keyboard focus opens it too. Devices without hover go straight through.
 */
export function LinkPreview({ rootRef }: { rootRef: RefObject<HTMLElement | null> }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef(0);
  const closeTimer = useRef(0);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !window.matchMedia("(hover: hover)").matches) return;

    const cancel = () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    };
    const open = (link: HTMLAnchorElement) => {
      cancel();
      openTimer.current = window.setTimeout(async () => {
        const doc = previewTarget(link.href, window.location.origin, await publishedPages());
        if (!doc || doc.href === window.location.pathname) return;
        // The card says it all; the browser's own tooltip would sit on top of it.
        link.removeAttribute("title");
        setPlace(null);
        setShown({ doc, link });
      }, OPEN_DELAY_MS);
    };
    const close = () => {
      cancel();
      closeTimer.current = window.setTimeout(() => setShown(null), CLOSE_DELAY_MS);
    };
    const linkOf = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLAnchorElement>("a[href]") : null;

    const onOver = (e: Event) => {
      const link = linkOf(e.target);
      if (link && root.contains(link)) open(link);
    };
    const onOut = (e: Event) => {
      if (linkOf(e.target)) close();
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
      root.removeEventListener("pointerover", onOver);
      root.removeEventListener("pointerout", onOut);
      root.removeEventListener("focusin", onOver);
      root.removeEventListener("focusout", onOut);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close);
    };
  }, [rootRef]);

  // Placed once the card has its size, so a long summary can still flip above the link.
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

  if (!shown) return null;
  const { doc } = shown;
  const progress = Math.round(readProgress(doc.slug));
  const colour = topicColor(doc.topic ?? undefined);

  return createPortal(
    <div
      ref={cardRef}
      className="hc"
      role="tooltip"
      style={{ "--c": colour, top: place?.top ?? 0, left: place?.left ?? 0, visibility: place ? "visible" : "hidden" } as CSSProperties}
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={() => setShown(null)}
    >
      <span className="k-tp">
        {[doc.topic, doc.kind, `${doc.reading_min} min`].filter(Boolean).join(" · ")}
      </span>
      <h5>{doc.title}</h5>
      {doc.summary && <p>{doc.summary}</p>}
      {progress > 0 && (
        <div className="rdbar">
          <div className="t">
            <span>you&apos;ve read</span>
            <b>{progress}%</b>
          </div>
          <i>
            <SmoothFill percent={progress} />
          </i>
        </div>
      )}
    </div>,
    document.body,
  );
}
