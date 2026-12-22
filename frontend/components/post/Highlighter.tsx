"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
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
import { OPEN_COMPANION_EVENT } from "../../lib/navigation";
import { useReaderAiGate } from "../../lib/ai/useAiGate";
import { useMediaQuery } from "../../lib/phone";
import { SelectionMenu, type SelectionMenuAction, type SelectionMenuExtra } from "../ui/SelectionMenu";
import { drawHighlights, quoteUrl, selectionInArticle, type Selected } from "./highlightDom";

/** Matches the quote route's limit; the card truncates the quote itself. */
const QUOTE_QUERY_MAX = 2000;

/** How long a touch selection must hold still before its menu appears, so the menu doesn't chase the handles. */
const SELECTION_REST_MS = 200;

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
  const leaving = useLeaveRef(ref);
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
  // Where it landed, which can differ from `prefer` when there was no room.
  const side = anchor && at && at.top >= anchor.bottom ? "below" : "above";
  return { ref: leaving, style, side } as const;
}

type BubbleDone = { made?: Highlight; openNote?: boolean };

/** The system's own selection handles hang below the text; on a touch screen the menu clears them. */
const TOUCH_HANDLE_CLEARANCE = 20;

type AskState = "ready" | "paused" | "hidden";

function SelectionBubble({
  selected,
  page,
  ask,
  touch,
  onDone,
}: {
  selected: Selected;
  page: HighlightPage;
  ask: AskState;
  touch: boolean;
  onDone: (done?: BubbleDone) => void;
}) {
  const [copied, setCopied] = useState<"link" | null>(null);
  const [sharing, setSharing] = useState(false);
  // Where the selection was when the menu opened; it stays put while the reader picks. On a touch
  // screen the system's callout sits above the text, so the menu goes under it (and under its handles).
  const [anchor] = useState(() => {
    const box = selected.range.getBoundingClientRect();
    return touch ? { top: box.top, bottom: box.bottom + TOUCH_HANDLE_CLEARANCE, left: box.left, width: box.width } : box;
  });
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
  const { ref, style, side } = useFloating(anchor, touch ? "below" : "above");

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
      <div ref={ref} className="ed-pop note-pop hl-share" style={style} role="dialog" aria-label="Quote card" onMouseDown={(e) => e.preventDefault()}>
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

  const actions: SelectionMenuAction[] = [
    { id: "highlight", label: "Highlight", glyph: "◐", onSelect: () => onDone({ made: highlight("y") }) },
    { id: "note", label: "Note", glyph: "✎", onSelect: () => onDone({ made: highlight("y"), openNote: true }) },
    { id: "quote", label: "Quote", glyph: "❝", onSelect: () => setSharing(true) },
    { id: "link", label: copied === "link" ? "Copied" : "Copy link", glyph: "#", onSelect: () => copy(quoteUrl(page.href, selected.quote), "link") },
  ];
  if (ask !== "hidden") {
    actions.push({
      id: "ask",
      label: "Ask",
      glyph: "✦",
      disabled: ask === "paused",
      reason: "AI answers are paused until next month.",
      onSelect: () => {
        window.dispatchEvent(new Event(OPEN_COMPANION_EVENT));
        onDone();
      },
    });
  }
  // The colours beyond yellow, and the definition when the selection is a glossary term, live behind "⋯".
  const extras: SelectionMenuExtra[] = HIGHLIGHT_COLOURS.filter((colour) => colour !== "y").map((colour) => ({
    id: colour,
    label: `${SWATCH[colour].label} highlight`,
    swatch: SWATCH[colour].colour,
    onSelect: () => onDone({ made: highlight(colour) }),
  }));
  if (term) extras.push({ id: "define", label: "Define", glyph: "Aa", expanded: defining, onSelect: () => setDefining((open) => !open) });

  return (
    // Pressing a button must not clear the selection it acts on.
    <div ref={ref} className="sel-float" style={style} onMouseDown={(e) => e.preventDefault()}>
      <SelectionMenu actions={actions} extras={extras} ariaLabel="Selection" side={side}>
        {term && defining && (
          <div className="sel-def" role="note">
            <b>{term.term}</b>
            <p>{term.definition}</p>
            <Link href={`/glossary#${term.id}`}>{usedInLabel(term.used_in)} →</Link>
          </div>
        )}
      </SelectionMenu>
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
 * Highlights and notes (ReaderPlus board) on a reading page: select text for the one selection menu
 * (Highlight, Note, Ask ✦, Quote, then Copy link and the other colours behind "⋯"; H highlights in
 * yellow), click a highlight for its note. Everything stays in this browser.
 */
export function Highlighter({ rootRef, page }: { rootRef: RefObject<HTMLElement | null>; page: HighlightPage }) {
  const all = useHighlights();
  const [selected, setSelected] = useState<Selected | null>(null);
  const [noting, setNoting] = useState<{ id: string; anchor: Box } | null>(null);
  const gate = useReaderAiGate();
  const ask: AskState = gate.state === "ready" ? "ready" : gate.state === "cap-reached" ? "paused" : "hidden";
  const touch = useMediaQuery("(pointer: coarse)");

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
    // Dragging the phone's own selection handles sends the page no touch or mouse event at all, only this one. A
    // selection that went away is left to the press that closes the menu: some phones drop it when a button is tapped.
    let resting = 0;
    const onHandlesMoved = () => {
      window.clearTimeout(resting);
      resting = window.setTimeout(() => {
        if (!window.getSelection()?.isCollapsed) setSelected(selectionInArticle(root));
      }, SELECTION_REST_MS);
    };
    if (touch) document.addEventListener("selectionchange", onHandlesMoved);
    root.addEventListener("mouseup", onSelect);
    root.addEventListener("touchend", onSelect);
    root.addEventListener("click", onMarkClick);
    window.addEventListener("keydown", onKeySelect);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(resting);
      document.removeEventListener("selectionchange", onHandlesMoved);
      root.removeEventListener("mouseup", onSelect);
      root.removeEventListener("touchend", onSelect);
      root.removeEventListener("click", onMarkClick);
      window.removeEventListener("keydown", onKeySelect);
      window.removeEventListener("scroll", onScroll);
    };
  }, [page, rootRef, touch]);

  // A click elsewhere (not on the bubble, which keeps the selection) closes it.
  useEffect(() => {
    if (!selected && !noting) return;
    const onDown = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest(".ed-pop, .sel-float")) return;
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
          ask={ask}
          touch={touch}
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
