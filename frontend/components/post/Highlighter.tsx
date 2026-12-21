"use client";

import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import {
  HIGHLIGHT_COLOURS,
  addHighlight,
  readHighlights,
  removeHighlight,
  updateHighlight,
  useHighlights,
  type Highlight,
  type HighlightColour,
} from "../../lib/highlights";
import { loadGlossary, termForSelection, usedInLabel, type GlossaryTerm } from "../../lib/glossary";
import { placeCard, type Box } from "../../lib/placement";
import { isTyping } from "../../lib/shortcuts";
import { drawHighlights, quoteUrl, selectionInArticle, type Selected } from "./highlightDom";

/** Matches the quote route's limit; the card truncates the quote itself. */
const QUOTE_QUERY_MAX = 2000;

export type HighlightPage = { slug: string; title: string; href: string };

const SWATCH: Record<HighlightColour, { label: string; colour: string }> = {
  y: { label: "Yellow", colour: "var(--warn)" },
  v: { label: "Violet", colour: "var(--vio)" },
  g: { label: "Green", colour: "var(--grn)" },
};

/** Fired when the set of this page's highlights the current version no longer contains changes. */
export const MISSING_HIGHLIGHTS_EVENT = "highlights-missing";
let missingOnPage = new Set<string>();
/** The ids of this page's highlights that the last drawing couldn't place. */
export function lastMissingHighlights(): Set<string> {
  return missingOnPage;
}

function useFloating(anchor: Box | null, prefer: "above" | "below") {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!anchor || !el) return setAt(null);
    setAt(
      placeCard(anchor, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, {
        prefer,
        centre: true,
      }),
    );
  }, [anchor, prefer]);
  const style: CSSProperties = { top: at?.top ?? 0, left: at?.left ?? 0, visibility: at ? "visible" : "hidden" };
  return { ref, style };
}

type BubbleDone = { made?: Highlight; openNote?: boolean };

function SelectionBubble({ selected, page, onDone }: { selected: Selected; page: HighlightPage; onDone: (done?: BubbleDone) => void }) {
  const [copied, setCopied] = useState<"link" | null>(null);
  const [sharing, setSharing] = useState(false);
  // Where the selection was when the bubble opened; it stays put while the reader picks.
  const [anchor] = useState(() => selected.range.getBoundingClientRect());
  // "Define" appears only when the selection is a glossary term.
  const [term, setTerm] = useState<GlossaryTerm | null>(null);
  const [defining, setDefining] = useState(false);
  useEffect(() => {
    let live = true;
    void loadGlossary().then((terms) => live && setTerm(termForSelection(terms, selected.quote)));
    return () => {
      live = false;
    };
  }, [selected.quote]);
  const { ref, style } = useFloating(anchor, "above");

  const highlight = (colour: HighlightColour) =>
    addHighlight({ ...page, block: selected.block, offset: selected.offset, quote: selected.quote, colour });

  const copy = async (text: string, what: "link") => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    window.setTimeout(() => onDone(), 900);
  };

  if (sharing) {
    const cardUrl = `/social/${encodeURIComponent(page.slug)}/quote?q=${encodeURIComponent(selected.quote.trim().slice(0, QUOTE_QUERY_MAX))}`;
    return (
      <div ref={ref} className="ed-pop note-pop hl-share" style={style} role="dialog" aria-label="Share quote" onMouseDown={(e) => e.preventDefault()}>
        <div className="k-lab">Quote card</div>
        {/* The card is drawn by the server; next/image has nothing to optimise in a generated PNG. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hl-share-card" src={cardUrl} alt={`Quote card: ${selected.quote.trim()}`} width={1200} height={630} />
        <div className="hl-note-acts">
          <button className="k-btn ghost xs" type="button" onClick={() => copy(quoteUrl(page.href, selected.quote), "link")}>
            {copied === "link" ? "Copied" : "Copy link"}
          </button>
          <a className="k-btn go xs" href={`${cardUrl}&download`} download={`${page.slug}-quote.png`} onClick={() => window.setTimeout(() => onDone(), 400)}>
            Download PNG
          </a>
        </div>
      </div>
    );
  }

  return (
    // Pressing a button must not clear the selection it acts on.
    <div ref={ref} className="ed-pop ed-bub" style={style} role="toolbar" aria-label="Highlight" onMouseDown={(e) => e.preventDefault()}>
      {HIGHLIGHT_COLOURS.map((colour) => (
        <button key={colour} type="button" aria-label={SWATCH[colour].label} onClick={() => onDone({ made: highlight(colour) })}>
          <span style={{ width: 14, height: 14, borderRadius: "50%", background: SWATCH[colour].colour }} />
        </button>
      ))}
      <i />
      <button type="button" onClick={() => onDone({ made: highlight("y"), openNote: true })}>
        <span className="tx">Note</span>
      </button>
      {term && (
        <button type="button" aria-expanded={defining} onClick={() => setDefining((open) => !open)}>
          <span className="tx">Define</span>
        </button>
      )}
      <button type="button" onClick={() => copy(quoteUrl(page.href, selected.quote), "link")}>
        <span className="tx">{copied === "link" ? "Copied" : "Copy link"}</span>
      </button>
      <button type="button" onClick={() => setSharing(true)}>
        <span className="tx">Share quote</span>
      </button>
      {term && defining && (
        <div className="sel-def" role="note">
          <b>{term.term}</b>
          <p>{term.definition}</p>
          <Link href={`/glossary#${term.id}`}>{usedInLabel(term.used_in)} →</Link>
        </div>
      )}
    </div>
  );
}

function NotePopover({ highlight, anchor, onClose }: { highlight: Highlight; anchor: Box; onClose: () => void }) {
  const [note, setNote] = useState(highlight.note);
  const { ref, style } = useFloating(anchor, "below");
  return (
    <div ref={ref} className="ed-pop note-pop" style={style} role="dialog" aria-label="Note on your highlight">
      <div className="k-lab">Note on your highlight</div>
      <textarea {...areaProps("text")} className="k-inp" aria-label="Note" value={note} autoFocus onChange={(e) => setNote(e.target.value)} />
      <div className="hl-note-acts">
        <button
          className="k-btn ghost xs"
          type="button"
          onClick={() => {
            removeHighlight(highlight.id);
            onClose();
          }}
        >
          Delete
        </button>
        <button
          className="k-btn go xs"
          type="button"
          onClick={() => {
            updateHighlight(highlight.id, { note: note.trim() });
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </div>
  );
}

/**
 * Highlights and notes (ReaderPlus board) on a reading page: select text for the bubble
 * (three colours, Note, Copy link, Share quote, or H for yellow), click a highlight for its
 * note. Everything stays in this browser.
 */
export function Highlighter({ rootRef, page }: { rootRef: RefObject<HTMLElement | null>; page: HighlightPage }) {
  const all = useHighlights();
  const [selected, setSelected] = useState<Selected | null>(null);
  const [noting, setNoting] = useState<{ id: string; anchor: Box } | null>(null);

  // Drawn after the article's own scripts (PostBody's effect) have run, and redrawn on any change.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const frame = requestAnimationFrame(() => {
      missingOnPage = drawHighlights(root, all.filter((h) => h.slug === page.slug));
      window.dispatchEvent(new Event(MISSING_HIGHLIGHTS_EVENT));
    });
    return () => cancelAnimationFrame(frame);
  }, [all, page.slug, rootRef]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onSelect = () => window.setTimeout(() => setSelected(selectionInArticle(root)), 0);
    const onKeySelect = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null);
        setNoting(null);
        return;
      }
      if (e.key.toLowerCase() !== "h" || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const current = selectionInArticle(root);
      if (!current) return;
      e.preventDefault();
      addHighlight({ ...page, block: current.block, offset: current.offset, quote: current.quote, colour: "y" });
      window.getSelection()?.removeAllRanges();
      setSelected(null);
    };
    const onMarkClick = (e: MouseEvent) => {
      const mark = (e.target as Element | null)?.closest<HTMLElement>("mark[data-hl]");
      if (!mark || !window.getSelection()?.isCollapsed) return;
      setNoting({ id: mark.dataset.hl ?? "", anchor: mark.getBoundingClientRect() });
    };
    const onScroll = () => {
      setNoting(null);
      setSelected((s) => (s ? selectionInArticle(root) : s));
    };
    root.addEventListener("mouseup", onSelect);
    root.addEventListener("touchend", onSelect);
    root.addEventListener("click", onMarkClick);
    window.addEventListener("keydown", onKeySelect);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      root.removeEventListener("mouseup", onSelect);
      root.removeEventListener("touchend", onSelect);
      root.removeEventListener("click", onMarkClick);
      window.removeEventListener("keydown", onKeySelect);
      window.removeEventListener("scroll", onScroll);
    };
  }, [page, rootRef]);

  // A click elsewhere (not on the bubble, which keeps the selection) closes it.
  useEffect(() => {
    if (!selected && !noting) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest(".ed-pop")) return;
      setSelected(null);
      setNoting(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [selected, noting]);

  const noted = noting ? readHighlights().find((h) => h.id === noting.id) : undefined;
  // Nothing floats until the reader selects or clicks, which also keeps the server render
  // (where there is no `document`) to nothing.
  if (!selected && !noted) return null;

  return createPortal(
    <>
      {selected && (
        <SelectionBubble
          key={`${selected.block}:${selected.offset}:${selected.quote.length}`}
          selected={selected}
          page={page}
          onDone={(done) => {
            const anchor = selected.range.getBoundingClientRect();
            window.getSelection()?.removeAllRanges();
            setSelected(null);
            // "Note" makes the highlight and opens its note straight away.
            if (done?.made && done.openNote) setNoting({ id: done.made.id, anchor });
          }}
        />
      )}
      {noting && noted && <NotePopover key={noted.id} highlight={noted} anchor={noting.anchor} onClose={() => setNoting(null)} />}
    </>,
    document.body,
  );
}
