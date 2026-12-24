"use client";

import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { runAction } from "../../lib/actions/registry";
import { drawCards, wordPlace, type CardDrawing, type WordPlace } from "../../lib/editor/cardDrawing";
import { addCard, cleanWord, insertCard, moveCard, placeInMarkdown, readCards, removeCard, tidyCard, writeWord, type Cards } from "../../lib/editor/cardWords";
import { loadedRenderer } from "../../lib/editor/renderWasm";
import { showUndoToast } from "../../lib/toast";
import { activateRenderedDoc } from "../DocInteractive";
import { GripIcon, TrashIcon } from "./BlockIcons";
import { glide, useCardOrder } from "./useCardOrder";

type DrawnCards = { source: string; block: Cards; drawing: CardDrawing };

/** The block's cards, ready to be typed in, or `null` for a block whose words are changed in its source. */
export function cardsOf(directive: string, source: string): DrawnCards | null {
  const block = readCards(directive, source);
  const drawing = block && drawCards(loadedRenderer().render(source).html, block);
  return drawing && { source, block, drawing };
}

const wordOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>("[data-word]") : null);
const cardOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>("[data-card]") : null);

function caretIn(element: HTMLElement): number {
  const selection = getSelection();
  if (!selection?.focusNode || !element.contains(selection.focusNode)) return element.textContent.length;
  const before = document.createRange();
  before.selectNodeContents(element);
  before.setEnd(selection.focusNode, selection.focusOffset);
  return before.toString().length;
}

/** Puts the caret in an element that holds only text, or selects all of it. */
function putCaret(element: HTMLElement, at: number | "all") {
  const text = element.firstChild;
  if (at === "all") getSelection()?.selectAllChildren(element);
  else if (text) getSelection()?.collapse(text, Math.min(at, text.textContent?.length ?? 0));
  else getSelection()?.collapse(element, 0);
}

/** While it is typed in, a word shows its Markdown: the signs around bold or code are part of what is written. */
function showMarkdown(element: HTMLElement, text: string) {
  const drawn = element.textContent;
  if (cleanWord(drawn) === text && element.childElementCount === 0) return;
  const at = placeInMarkdown(text, drawn, caretIn(element));
  element.textContent = text;
  putCaret(element, at);
}

/** Cards this small have no room for the buttons, which stand at their lower edge instead: above is the block's own bar. */
const SMALL = new Set(["fact", "row"]);

/**
 * A block made of cards, drawn as the site draws it, with its words typed where they are. The selected block has a place to add a
 * card, and the card in use has a grip and a delete button.
 */
export function CardWords({ cards, selected, editor, getPos, onChange, onAsk }: {
  cards: DrawnCards;
  selected: boolean;
  editor: Editor;
  getPos: () => number | undefined;
  onChange: (source: string) => void;
  /** Asks the assistant about one card, in a block that can be asked about part by part. */
  onAsk?: (card: HTMLElement) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const shown = useRef<CardDrawing | null>(null);
  const latest = useRef({ cards, onChange });
  /** What typing last made of the block; any other change came from elsewhere, such as undo. */
  const typed = useRef<string | null>(null);
  /** Where to put the caret, and where each card stood, once a change is drawn. */
  const next = useRef<{ place: WordPlace; at: "all" | number } | null>(null);
  const stood = useRef<(DOMRect | undefined)[] | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const drag = useCardOrder();

  const { block, drawing, source } = cards;
  const count = block.cards.length;
  const inUse = selected && active !== null && active < count && !block.cards[active].fixed ? active : null;
  const small = SMALL.has(block.kind.noun);

  const textAt = ({ card, index }: WordPlace) => latest.current.cards.block.cards[card]?.words[index]?.text ?? "";

  const focusWord = useCallback((place: WordPlace, at: "all" | number) => {
    const element = shown.current?.words[place.card]?.[place.index];
    if (!element) return;
    element.focus({ preventScroll: false });
    showMarkdown(element, textAt(place));
    putCaret(element, at);
  }, []);

  /** The buttons stand at the end of their card's first line, clear of the words under it, or at the lower edge of a card too small to hold them. */
  const placeTools = useCallback(() => {
    const [box, bar] = [frame.current, tools.current];
    const card = bar && shown.current?.cards[Number(bar.dataset.for)];
    if (!box || !card) return;
    const outer = box.getBoundingClientRect();
    const inner = card.getBoundingClientRect();
    const rtl = getComputedStyle(box).direction === "rtl";
    const inset = small ? 0 : matchMedia("(pointer: coarse)").matches ? 4 : 7;
    const end = (rtl ? inner.left - outer.left : outer.right - inner.right) + inset;
    // A table wider than the page has rows that end out of sight.
    bar.style.insetInlineEnd = `${small ? Math.max(0, Math.min(end, outer.width - bar.offsetWidth)) : end}px`;
    // On the line between two rows, so that they cover the words of neither; pills have none and are cleared.
    const under = inner.bottom - outer.top - (card instanceof HTMLTableRowElement ? bar.offsetHeight / 2 : 0);
    bar.style.insetBlockStart = `${small ? under : inner.top - outer.top + inset}px`;
  }, [small]);

  useLayoutEffect(() => {
    latest.current = { cards, onChange };
  });

  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const was = shown.current;
    const current = root.contains(document.activeElement) ? wordOf(document.activeElement) : null;
    if (was && current && was.frame === drawing.frame && !next.current && !stood.current) {
      // Replacing the word that is typed in would close a phone's keyboard, so only the others are drawn again.
      for (const [card, words] of was.words.entries()) {
        for (const [index, element] of words.entries()) {
          if (element !== current && drawing.drawn[card][index] !== was.drawn[card][index]) element.innerHTML = drawing.drawn[card][index];
        }
      }
      was.drawn = drawing.drawn;
      if (source !== typed.current) {
        const at = caretIn(current);
        current.textContent = textAt(wordPlace(current));
        putCaret(current, at);
      }
      return;
    }
    const stay = current && { place: wordPlace(current), at: caretIn(current) };
    root.replaceChildren(...drawing.nodes);
    shown.current = drawing;
    const goTo = next.current ?? stay;
    const from = stood.current;
    next.current = null;
    stood.current = null;
    if (goTo) focusWord(goTo.place, goTo.at);
    if (from) glide(drawing.cards, from);
  }, [drawing, source, focusWord]);

  useEffect(() => (host.current ? activateRenderedDoc(host.current) : undefined), [drawing]);

  useLayoutEffect(() => {
    placeTools();
    const root = host.current;
    if (!root || inUse === null) return;
    const resized = new ResizeObserver(placeTools);
    resized.observe(root);
    return () => resized.disconnect();
  }, [inUse, drawing, placeTools]);

  const selectBlock = useCallback(() => {
    const pos = getPos();
    const { selection, doc } = editor.state;
    if (typeof pos !== "number" || (selection instanceof NodeSelection && selection.from === pos)) return;
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(doc, pos)));
  }, [editor, getPos]);

  // Listened to on the element itself: the editor reads keys and input below React's own listeners.
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const listening = new AbortController();
    const on = <Name extends keyof HTMLElementEventMap>(name: Name, listener: (event: HTMLElementEventMap[Name]) => void) => root.addEventListener(name, listener, { signal: listening.signal });
    const finish = () => {
      selectBlock();
      editor.view.focus();
    };

    on("focusin", (event) => {
      const element = wordOf(event.target);
      if (!element) return;
      typed.current = null;
      selectBlock();
      setActive(wordPlace(element).card);
      // The press that brought the focus places its caret after this.
      requestAnimationFrame(() => document.activeElement === element && showMarkdown(element, textAt(wordPlace(element))));
    });
    on("focusout", (event) => {
      const element = wordOf(event.target);
      if (!element || !root.contains(element)) return;
      const { card, index } = wordPlace(element);
      element.innerHTML = shown.current?.drawn[card]?.[index] ?? "";
      // Once whatever takes the focus has it, or the card would be drawn again under the press.
      setTimeout(() => {
        const focused = wordOf(document.activeElement);
        if (focused && root.contains(focused) && wordPlace(focused).card === card) return;
        const { cards: now, onChange: write } = latest.current;
        const tidied = card < now.block.cards.length ? tidyCard(now.block, card) : null;
        if (tidied !== null) write(tidied);
      });
    });
    on("input", (event) => {
      const element = wordOf(event.target);
      if (!element) return;
      const text = element.textContent;
      // An emptied element keeps a line break, which would hide its hint.
      if (!text.trim() && element.firstChild && !(event as InputEvent).isComposing) element.replaceChildren();
      const { cards: now, onChange: write } = latest.current;
      const { card, index } = wordPlace(element);
      const written = writeWord(now.block, card, index, text);
      if (written === null || written === now.source) return;
      typed.current = written;
      write(written);
    });
    on("beforeinput", (event) => {
      const element = wordOf(event.target);
      if (!element) return;
      if (event.inputType === "insertParagraph" || event.inputType === "insertLineBreak") {
        event.preventDefault();
        const { card, index } = wordPlace(element);
        if (shown.current?.words[card][index + 1]) focusWord({ card, index: index + 1 }, Infinity);
        else finish();
      } else if (event.inputType === "historyUndo" || event.inputType === "historyRedo") {
        event.preventDefault();
        editor.commands[event.inputType === "historyUndo" ? "undo" : "redo"]();
      }
    });
    on("keydown", (event) => {
      const element = wordOf(event.target);
      if (!element || event.isComposing) return;
      const key = event.key.toLowerCase();
      const mod = event.metaKey || event.ctrlKey;
      if (key === "escape") finish();
      else if (mod && event.shiftKey && key === "e") {
        const pos = getPos();
        if (typeof pos === "number") editor.commands.openCodeWindow(pos);
      }
      // Chrome's own go past the word, to the whole post or its ends; after "select all" the next key would replace the post.
      else if (mod && key === "a") putCaret(element, "all");
      else if (mod && !event.shiftKey && ["home", "end", "arrowup", "arrowdown"].includes(key)) putCaret(element, key === "home" || key === "arrowup" ? 0 : Infinity);
      else if (mod && (key === "z" || key === "y")) editor.commands[key === "y" || event.shiftKey ? "redo" : "undo"]();
      else return;
      event.preventDefault();
      event.stopPropagation();
    });
    // Selecting stops at the ends of the word it began in, for the same reason.
    document.addEventListener("selectionchange", () => {
      const selection = getSelection();
      const word = wordOf(selection?.anchorNode?.parentElement ?? null) ?? wordOf(selection?.anchorNode ?? null);
      if (!selection?.anchorNode || !selection.focusNode || !word || !root.contains(word) || word.contains(selection.focusNode)) return;
      const past = word.compareDocumentPosition(selection.focusNode) & Node.DOCUMENT_POSITION_FOLLOWING;
      selection.extend(word, past ? word.childNodes.length : 0);
    }, { signal: listening.signal });
    on("mousedown", (event) => {
      if (!(event.target instanceof HTMLElement) || wordOf(event.target)) return;
      // The rest of a word's line counts as the word.
      const word = event.target.querySelector<HTMLElement>(":scope > [data-word]");
      if (!word) return;
      event.preventDefault();
      event.stopPropagation();
      focusWord(wordPlace(word), Infinity);
    });
    on("dragstart", (event) => {
      // Selected words dragged a little would be dropped into the post beside the block.
      const from = event.target instanceof Text ? event.target.parentElement : event.target;
      if (!wordOf(from)) return;
      event.preventDefault();
      event.stopPropagation();
    });
    on("click", (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("a, summary")) event.preventDefault();
      if (!event.target.closest(".cw-add")) return;
      const { cards: now, onChange: write } = latest.current;
      next.current = { place: { card: now.block.cards.length, index: 0 }, at: "all" };
      write(addCard(now.block));
    });
    on("pointerover", (event) => {
      const card = cardOf(event.target);
      if (card) setActive(Number(card.dataset.card));
    });
    return () => listening.abort();
  }, [editor, getPos, selectBlock, focusWord]);

  const shift = (from: number, to: number): boolean => {
    const moved = moveCard(block, from, to);
    const places = shown.current?.cards.map((card) => card.getBoundingClientRect());
    if (moved === source || !places) return false;
    places.splice(to, 0, ...places.splice(from, 1));
    stood.current = places;
    setActive(to);
    onChange(moved);
    return true;
  };

  const remove = (at: number) => {
    const card = block.cards[at];
    stood.current = shown.current?.cards.filter((_, other) => other !== at).map((other) => other.getBoundingClientRect()) ?? null;
    onChange(removeCard(block, at));
    setActive(null);
    editor.view.focus();
    const after = editor.state.doc;
    const { noun } = block.kind;
    showUndoToast(`${noun[0].toUpperCase()}${noun.slice(1)} deleted`, () => {
      // Untouched since, the history takes it back whole; typed past, only the card returns, where it was.
      if (editor.state.doc === after) runAction("editor.undo", { stay: true });
      else latest.current.onChange(insertCard(latest.current.cards.block, Math.min(at, latest.current.cards.block.cards.length), card));
    });
  };

  const startDrag = (event: ReactPointerEvent<HTMLElement>, from: number) => {
    const list = shown.current?.cards;
    if (list) drag(event, from, block.cards[0].fixed ? 1 : 0, { cards: list, onMove: placeTools, onDrop: shift, onCancel: placeTools });
  };

  const moveByKey = (event: ReactKeyboardEvent, from: number) => {
    const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    event.stopPropagation();
    const to = from + by;
    if (to < count && to >= 0 && !block.cards[to].fixed) shift(from, to);
  };

  /** With the mouse gone, the buttons go back to the card that is typed in. */
  const leave = (event: ReactPointerEvent) => {
    if (event.pointerType === "touch" || tools.current?.contains(document.activeElement)) return;
    const word = wordOf(document.activeElement);
    setActive(word && host.current?.contains(word) ? wordPlace(word).card : null);
  };

  const name = inUse === null ? "" : block.cards[inUse].words[0]?.text || `${block.kind.noun} ${inUse + 1}`;
  return (
    <div ref={frame} className={onAsk ? "cw asks" : "cw"} onPointerLeave={leave}>
      <div ref={host} className="nv-render px live" />
      {inUse !== null && (
        <div ref={tools} className="cw-tools" data-for={inUse}>
          {onAsk && (
            <button type="button" className="cw-ask" aria-label={`Ask about ${name}`} data-tip={`Ask about this ${block.kind.noun}`} onClick={() => {
              const card = shown.current?.cards[inUse];
              if (card) onAsk(card);
            }}>
              ✦
            </button>
          )}
          <button
            type="button"
            className="cw-grip"
            aria-label={`Move ${name}`}
            data-tip="Drag, or press the arrow keys, to move"
            // The block around it can be dragged too, and would be.
            onMouseDown={(event) => event.preventDefault()}
            onPointerDown={(event) => {
              event.currentTarget.focus();
              startDrag(event, inUse);
            }}
            onKeyDown={(event) => moveByKey(event, inUse)}
          >
            <GripIcon />
          </button>
          <button type="button" className="cw-del" aria-label={`Delete ${name}`} data-tip={`Delete this ${block.kind.noun}`} onClick={() => remove(inUse)}>
            <TrashIcon />
          </button>
        </div>
      )}
    </div>
  );
}
