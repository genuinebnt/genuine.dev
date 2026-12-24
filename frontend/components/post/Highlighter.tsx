"use client";

import { useCopied } from "../ui/useCopied";
import { useLeaveRef } from "@/lib/leaveMotion";
import { areaProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type RefObject } from "react";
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
import { placeCard } from "../../lib/placement";
import { useBeside } from "../../hooks/useBeside";
import { isTyping } from "../../lib/shortcuts";
import { OPEN_COMPANION_EVENT } from "../../lib/navigation";
import { useReaderAiGate } from "../../lib/ai/useAiGate";
import { useMediaQuery } from "../../lib/phone";
import { SelectionMenu, type SelectionMenuAction, type SelectionMenuExtra } from "../ui/SelectionMenu";
import { drawHighlights, markedText, quoteUrl, selectionInArticle, type Selected } from "./highlightDom";
import { onOutsidePress } from "../../lib/outsidePress";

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

/** The menu or the note, centred over or under the words it belongs to. `shown` changes when the card becomes another one. */
function useBesideWords(words: () => Range | null, { prefer, shown = true, below = 0 }: { prefer: "above" | "below"; shown?: unknown; below?: number }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const ref = useLeaveRef(cardRef);
  const { place, floating } = useBeside({
    cardRef,
    shown,
    anchor: words,
    put: (range, card, room) => {
      const { top, bottom, left, width } = range.getBoundingClientRect();
      const at = placeCard({ top, bottom: bottom + below, left, width }, card, room, { prefer, centre: true });
      return { ...at, side: at.top < top ? ("above" as const) : ("below" as const) };
    },
  });
  return { ref, floating, side: place?.side ?? prefer, placed: place !== null };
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
  const { copy, said } = useCopied();
  const [sharing, setSharing] = useState(false);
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
  // On a touch screen the system's callout sits above the text, so the menu goes under it (and under its handles).
  const { ref, floating, side } = useBesideWords(() => selected.range, {
    prefer: touch ? "below" : "above",
    below: touch ? TOUCH_HANDLE_CLEARANCE : 0,
    shown: sharing ? "quote card" : "menu",
  });

  const highlight = (colour: HighlightColour) =>
    addHighlight({ ...page, block: selected.block, offset: selected.offset, quote: selected.quote, colour });

  const copyQuote = async () => {
    // A refused copy keeps the menu open, so its words can be read.
    if (await copy(quoteUrl(page.href, selected.quote))) window.setTimeout(() => onDone(), 900);
  };

  if (sharing) {
    const cardUrl = `/social/${encodeURIComponent(page.slug)}/quote?q=${encodeURIComponent(selected.quote.trim().slice(0, QUOTE_QUERY_MAX))}`;
    return (
      <div ref={ref} className="ed-pop note-pop hl-share" {...floating} role="dialog" aria-label="Quote card" onMouseDown={(e) => e.preventDefault()}>
        <div className="k-lab">Quote card</div>
        {/* The card is drawn by the server; next/image has nothing to optimise in a generated PNG. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hl-share-card" src={cardUrl} alt={`Quote card: ${selected.quote.trim()}`} width={1200} height={630} />
        <div className="hl-note-acts">
          <button className="k-btn ghost xs" type="button" onClick={() => void copyQuote()}>
            {said("Copy link")}
          </button>
          <a className="k-btn go xs" href={`${cardUrl}&download`} download={`${page.slug}-quote.png`} onClick={() => window.setTimeout(() => onDone(), 400)}>
            Download PNG
          </a>
        </div>
      </div>
    );
  }

  const actions: SelectionMenuAction[] = [
    { id: "highlight", label: "Highlight", icon: "highlight", onSelect: () => onDone({ made: highlight("y") }) },
    { id: "note", label: "Note", icon: "edit", onSelect: () => onDone({ made: highlight("y"), openNote: true }) },
    { id: "quote", label: "Quote", icon: "quote", onSelect: () => setSharing(true) },
    { id: "link", label: said("Copy link"), icon: "link", onSelect: () => void copyQuote() },
  ];
  if (ask !== "hidden") {
    actions.push({
      id: "ask",
      label: "Ask",
      icon: "star",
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
    <div ref={ref} className="sel-float" {...floating} onMouseDown={(e) => e.preventDefault()}>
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

function NotePopover({ highlight, words, onClose }: { highlight: Highlight; words: () => Range | null; onClose: () => void }) {
  const [note, setNote] = useState(highlight.note);
  const { ref, floating, placed } = useBesideWords(words, { prefer: "below" });
  // Once it is in its place: a field that is still hidden refuses the focus, and typing would then press the page's shortcuts.
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (placed) field.current?.focus({ preventScroll: true });
  }, [placed]);
  return (
    <div ref={ref} className="ed-pop note-pop" {...floating} role="dialog" aria-label="Note on your highlight">
      <div className="k-lab">Note on your highlight</div>
      <textarea {...areaProps("text")} ref={field} className="k-inp" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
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
  const [noting, setNoting] = useState<{ id: string; made?: Range } | null>(null);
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
      setNoting({ id: mark.dataset.hl ?? "" });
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
    return () => {
      window.clearTimeout(resting);
      document.removeEventListener("selectionchange", onHandlesMoved);
      root.removeEventListener("mouseup", onSelect);
      root.removeEventListener("touchend", onSelect);
      root.removeEventListener("click", onMarkClick);
      window.removeEventListener("keydown", onKeySelect);
    };
  }, [page, rootRef, touch]);

  // A click elsewhere (not on the bubble, which keeps the selection) closes it.
  useEffect(() => {
    if (!selected && !noting) return;
    return onOutsidePress(
      (target) => target.closest(".ed-pop, .sel-float") !== null,
      () => {
        setSelected(null);
        setNoting(null);
      },
    );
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
            window.getSelection()?.removeAllRanges();
            setSelected(null);
            // "Note" makes the highlight and opens its note straight away.
            if (done?.made && done.openNote) setNoting({ id: done.made.id, made: selected.range });
          }}
        />
      )}
      {/* A highlight just made is drawn a frame later, so its note opens at the words that were selected. */}
      {noting && noted && <NotePopover key={noted.id} highlight={noted} words={() => (rootRef.current && markedText(rootRef.current, noted.id)) ?? noting.made ?? null} onClose={() => setNoting(null)} />}
    </>,
    document.body,
  );
}
