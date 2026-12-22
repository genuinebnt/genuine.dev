"use client";

import { useEffect, useState } from "react";
import type { Editor } from "@tiptap/core";
import { Selection } from "@tiptap/pm/state";
import { HOLD_MS, SLIP_PX } from "../../hooks/useLongPress";
import { blockBoxes, blockRunOf, blocksTouched, boxBetween, selectBlocks, tapBlock, type BlockRun, type Box } from "../../lib/editor/blockRange";

/** A mouse press that moves less than this is a click. */
const CLICK_PX = 4;
/** Within this distance of the top or bottom of the page the page scrolls, faster nearer the edge. */
const EDGE_PX = 56;
const SCROLL_PX_PER_SECOND = 1100;

type Point = { x: number; y: number };
type Drag = {
  /** Where the drag began, measured on the page so that scrolling carries it along. */
  start: Point;
  /** Where the pointer is now, in the window. */
  pointer: Point;
  touch: boolean;
  /** Drawing: a mouse has moved, or a finger has been held long enough. */
  live: boolean;
  /** The blocks Shift adds to. */
  keep: BlockRun | null;
  before: Selection;
};

/**
 * Press in the empty margin of the page and drag: a rectangle is drawn, and every block it touches is selected. A finger
 * scrolls the page, so there it is held still for a moment first. Shift adds to the blocks already selected, Escape gives
 * the drag up, and a plain click in the margin lets go of the selection.
 *
 * A phone has next to no margin, so while blocks are selected a tap on another adds it and a tap on a selected one lets it go.
 */
export function BlockMarquee({ editor, page }: { editor: Editor | null; page: HTMLElement | null }) {
  const [box, setBox] = useState<Box | null>(null);

  useEffect(() => {
    const scroller = page?.parentElement;
    if (!editor || !page || !scroller) return;
    let drag: Drag | null = null;
    let frame = 0;
    let hold = 0;
    let tap: { from: Point; at: number } | null = null;

    const select = (selection: Selection) => {
      if (!editor.state.selection.eq(selection)) editor.view.dispatch(editor.state.tr.setSelection(selection));
    };

    /** The page around the text: never a block, a field or a button. */
    const isMargin = (target: EventTarget | null) =>
      target instanceof Element && (target === scroller || target === page || target === editor.view.dom.parentElement || target.matches(".ed-px, .ed-gut"));

    const draw = (at: Drag) => {
      const view = scroller.getBoundingClientRect();
      const origin = page.getBoundingClientRect();
      const end = { x: Math.min(Math.max(at.pointer.x, view.left), view.right), y: Math.min(Math.max(at.pointer.y, view.top), view.bottom) };
      const drawn = boxBetween({ x: at.start.x + origin.left, y: at.start.y + origin.top }, end);
      setBox({ left: drawn.left - origin.left, top: drawn.top - origin.top, right: drawn.right - origin.left, bottom: drawn.bottom - origin.top });
      const touched = blocksTouched(drawn, blockBoxes(editor.view));
      const runs = [touched, at.keep].filter((run) => run !== null);
      if (runs.length === 0) return select(at.before);
      select(selectBlocks(editor.state.doc, Math.min(...runs.map((run) => run.first)), Math.max(...runs.map((run) => run.last))));
    };

    /** One step per frame: scroll when the pointer is at an edge, by the time that passed, then draw what is under it. */
    const step = (last: number) => (now: number) => {
      if (!drag?.live) return;
      const view = scroller.getBoundingClientRect();
      const above = Math.max(0, view.top + EDGE_PX - drag.pointer.y);
      const below = Math.max(0, drag.pointer.y - (view.bottom - EDGE_PX));
      const pull = Math.min(1, below / EDGE_PX) - Math.min(1, above / EDGE_PX);
      if (pull !== 0) scroller.scrollTop += (pull * SCROLL_PX_PER_SECOND * (now - last)) / 1000;
      draw(drag);
      frame = requestAnimationFrame(step(now));
    };

    const begin = (pointer: Point, touch: boolean, adding: boolean) => {
      const origin = page.getBoundingClientRect();
      const { selection } = editor.state;
      drag = {
        start: { x: pointer.x - origin.left, y: pointer.y - origin.top },
        pointer,
        touch,
        live: false,
        keep: adding ? blockRunOf(selection) : null,
        before: blockRunOf(selection) && !adding ? Selection.near(selection.$from) : selection,
      };
    };
    const goLive = () => {
      if (!drag) return;
      drag.live = true;
      scroller.classList.add("ed-marking");
      // The keyboard acts on the selection; on a touch screen focus would raise the on-screen one over it instead.
      if (drag.touch) window.getSelection()?.removeAllRanges();
      else editor.view.focus();
      frame = requestAnimationFrame(step(performance.now()));
    };
    const stop = () => {
      drag = null;
      window.clearTimeout(hold);
      cancelAnimationFrame(frame);
      scroller.classList.remove("ed-marking");
      setBox(null);
    };
    const far = (point: Point, from: Drag, limit: number) => Math.hypot(point.x - from.pointer.x, point.y - from.pointer.y) > limit;

    const onMouseMove = (event: MouseEvent) => {
      if (!drag) return;
      const point = { x: event.clientX, y: event.clientY };
      if (drag.live) drag.pointer = point;
      else if (far(point, drag, CLICK_PX)) goLive();
    };
    const onMouseUp = () => {
      if (drag && !drag.live) {
        // What a click in the margin does by itself, had its default not been prevented.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        if (!drag.keep) select(drag.before);
      }
      stop();
    };
    const onMouseDown = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || drag || !isMargin(event.target)) return;
      // Otherwise the browser starts selecting text from the nearest word.
      event.preventDefault();
      begin({ x: event.clientX, y: event.clientY }, false, event.shiftKey);
    };

    const onTouchStart = (event: TouchEvent) => {
      // A second finger is a pinch or a scroll.
      if (drag) return stop();
      tap = null;
      if (event.touches.length !== 1) return;
      const { clientX: x, clientY: y } = event.touches[0];
      if (blockRunOf(editor.state.selection) && event.target instanceof Node && editor.view.dom.contains(event.target)) tap = { from: { x, y }, at: event.timeStamp };
      // Not the event's target: a finger is wide, and browsers give a touch beside a paragraph to the paragraph.
      if (!isMargin(document.elementFromPoint(x, y))) return;
      begin({ x, y }, true, false);
      hold = window.setTimeout(goLive, HOLD_MS);
    };
    const onTouchMove = (event: TouchEvent) => {
      if (tap && Math.hypot(event.touches[0].clientX - tap.from.x, event.touches[0].clientY - tap.from.y) > SLIP_PX) tap = null;
      if (!drag?.touch) return;
      const { clientX: x, clientY: y } = event.touches[0];
      if (drag.live) {
        event.preventDefault();
        drag.pointer = { x, y };
      } else if (far({ x, y }, drag, SLIP_PX)) stop();
    };
    const onTap = (event: TouchEvent, { from, at }: { from: Point; at: number }) => {
      const run = blockRunOf(editor.state.selection);
      const index = blockBoxes(editor.view).findIndex((box) => from.y >= box.top && from.y <= box.bottom);
      if (!run || index === -1 || event.timeStamp - at > HOLD_MS) return;
      // No click follows, which would put the caret in the block or press what is inside it.
      event.preventDefault();
      const next = tapBlock(run, index);
      select(next ? selectBlocks(editor.state.doc, next.first, next.last) : Selection.near(editor.state.selection.$from));
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (tap && !drag?.live) onTap(event, tap);
      tap = null;
      if (!drag?.touch) return;
      // No click follows a held finger, so nothing lets go of what it just selected.
      if (drag.live) event.preventDefault();
      stop();
    };
    const onHeldMenu = (event: Event) => {
      if (drag?.touch) event.preventDefault();
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !drag?.live) return;
      event.preventDefault();
      event.stopPropagation();
      select(drag.before);
      stop();
    };

    // An edit from elsewhere moves the blocks: the selection the drag would return to is no longer in this document.
    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
      if (transaction.docChanged) stop();
    };

    scroller.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("blur", stop);
    window.addEventListener("keydown", onKey, true);
    scroller.addEventListener("touchstart", onTouchStart, { passive: true });
    // Not passive: once the finger has been held, its moves draw instead of scrolling.
    scroller.addEventListener("touchmove", onTouchMove, { passive: false });
    scroller.addEventListener("touchend", onTouchEnd);
    scroller.addEventListener("touchcancel", stop);
    scroller.addEventListener("contextmenu", onHeldMenu);
    scroller.addEventListener("selectstart", onHeldMenu);
    editor.on("transaction", onTransaction);
    return () => {
      stop();
      scroller.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("blur", stop);
      window.removeEventListener("keydown", onKey, true);
      scroller.removeEventListener("touchstart", onTouchStart);
      scroller.removeEventListener("touchmove", onTouchMove);
      scroller.removeEventListener("touchend", onTouchEnd);
      scroller.removeEventListener("touchcancel", stop);
      scroller.removeEventListener("contextmenu", onHeldMenu);
      scroller.removeEventListener("selectstart", onHeldMenu);
      editor.off("transaction", onTransaction);
    };
  }, [editor, page]);

  if (!box) return null;
  return <div className="ed-marquee" aria-hidden="true" style={{ left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }} />;
}
