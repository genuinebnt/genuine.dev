"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useMediaQuery } from "../../../lib/phone";
import { replyTo, type Reply } from "../../../lib/agent/reply";
import { scrollerOf } from "../../../lib/scroller";
import { Icon } from "./icons";
import type { Turn } from "./useAssistant";

/** How long a selection must hold still, so the button does not chase the pointer or a phone's handles. */
const REST_MS = 200;
const GAP = 6;
/** A phone's own selection handles hang below the words. */
const BELOW_HANDLES = 20;

type Selected = { reply: Reply; range: Range };

const answerOf = (node: Node) => (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>("[data-run]") ?? null;

/** What is selected now when it is words of one answer inside `chat`. */
function selectedAnswer(chat: HTMLElement): Selected | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0).cloneRange();
  const answer = answerOf(range.startContainer);
  if (!answer?.dataset.run || !chat.contains(answer)) return null;
  if (answerOf(range.endContainer) !== answer) {
    // Three clicks on the last paragraph end the selection at the start of what follows the answer, with no words of it.
    const words = range.toString().trim();
    range.setEnd(answer, answer.childNodes.length);
    if (range.toString().trim() !== words) return null;
  }
  const reply = replyTo(answer.dataset.run, selection.toString());
  return reply && { reply, range };
}

type Place = { top: number; left: number };

/** Where `button` goes in `chat` beside the selected words, or null when they are no longer shown. */
function besideWords(chat: HTMLElement, button: HTMLElement, words: Range, touch: boolean): Place | null {
  const lines = words.getClientRects();
  if (lines.length === 0) return null;
  const [first, last] = [lines[0], lines[lines.length - 1]];
  const edge = chat.getBoundingClientRect();
  const seen = scrollerOf(chat).getBoundingClientRect();
  const above = first.top - GAP - button.offsetHeight;
  const under = last.bottom + (touch ? BELOW_HANDLES : GAP);
  const top = touch || above < seen.top ? under : above;
  // Beside words longer than the window it would be out of sight, so it lies over them.
  const inView = Math.max(seen.top + GAP, Math.min(top, seen.bottom - GAP - button.offsetHeight));
  const left = (touch ? last : first).left - edge.left;
  return { top: inView - edge.top, left: Math.max(0, Math.min(left, edge.width - button.offsetWidth)) };
}

/**
 * The Reply button beside words selected in a finished answer (docs/redesign/ReplyRateSearch.html): above them, and below them on a touch
 * screen, where the system's own menu is above. It lies in the conversation (`chat`, a positioned box), so the two scroll as one.
 */
export default function ReplyToSelection({ chat, turns, onReply }: { chat: RefObject<HTMLElement | null>; turns: Turn[]; onReply: (reply: Reply) => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [at, setAt] = useState<Place | null>(null);
  const touch = useMediaQuery("(pointer: coarse)");
  const finished = selected && turns.some((turn) => turn.role === "bot" && turn.view.runId === selected.reply.run && turn.view.status === "done");

  useEffect(() => {
    let timer: number | undefined;
    const onChange = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setSelected(chat.current && selectedAnswer(chat.current)), REST_MS);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [chat]);

  // Again when a drawing above finishes or the panel is made narrower, which moves the words.
  useLayoutEffect(() => {
    const [box, own] = [chat.current, button.current];
    if (!box || !own || !selected) return setAt(null);
    const place = () => setAt(besideWords(box, own, selected.range, touch));
    place();
    const moved = new ResizeObserver(place);
    moved.observe(box);
    return () => moved.disconnect();
  }, [chat, selected, touch, finished]);

  if (!selected || !finished) return null;
  return (
    <button
      ref={button}
      type="button"
      className="ag-re-to"
      style={{ top: at?.top ?? 0, left: at?.left ?? 0, visibility: at ? "visible" : "hidden" }}
      // The press must not clear the words it is about.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        window.getSelection()?.removeAllRanges();
        setSelected(null);
        onReply(selected.reply);
      }}
    >
      <Icon name="reply" />
      Reply
    </button>
  );
}
