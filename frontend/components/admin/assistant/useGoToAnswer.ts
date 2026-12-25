import { useCallback, useEffect, useRef, type RefObject } from "react";
import { showToast } from "../../../lib/toast";
import { useAssistantThread } from "./AssistantProvider";

/** Left free above the answer, so the end of its question shows too. */
const ROOM_ABOVE = 44;
/** Answers above it are still being drawn for about this long after a conversation opens, and each one moves it. */
const DRAWING_MS = 2000;
/** As long as the light in _assistant.scss. */
const LIT_MS = 2400;

/** Keeps `answer` at the top of `box` until what is above it has been drawn or the owner moves the chat themselves. */
function holdAtTop(box: HTMLElement, answer: HTMLElement): () => void {
  const align = () => void (box.scrollTop += answer.getBoundingClientRect().top - box.getBoundingClientRect().top - ROOM_ABOVE);
  align();
  const drawing = new ResizeObserver(align);
  for (const part of box.children) drawing.observe(part);
  const own = new AbortController();
  const stop = () => {
    drawing.disconnect();
    own.abort();
    window.clearTimeout(timer);
  };
  const timer = window.setTimeout(stop, DRAWING_MS);
  for (const moved of ["wheel", "touchmove", "keydown", "pointerdown"]) box.addEventListener(moved, stop, { passive: true, signal: own.signal });
  return stop;
}

/** Lights `answer` for a moment and puts the reading place there, so a screen reader goes on from it as well. */
function light(answer: HTMLElement) {
  answer.dataset.lit = "";
  window.setTimeout(() => delete answer.dataset.lit, LIT_MS);
  answer.tabIndex = -1;
  answer.focus({ preventScroll: true });
}

/** Takes the chat in `feed` to the answer a conversation was opened at. `letGo` stops it from following its own end. */
export function useGoToAnswer(feed: RefObject<HTMLElement | null>, letGo: () => void) {
  const { target, reached, turns, showVersion, openThread, thread } = useAssistantThread();
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const show = useCallback(
    async (id: string, run: string) => {
      await showVersion(run);
      await openThread(id, run);
    },
    [showVersion, openThread],
  );

  useEffect(() => {
    const box = feed.current;
    if (!target || !box) return;
    reached();
    const answer = box.querySelector<HTMLElement>(`[data-run="${CSS.escape(target)}"]`);
    if (answer) {
      letGo();
      stop.current?.();
      stop.current = holdAtTop(box, answer);
      light(answer);
    } else if (thread && !turns.some((turn) => turn.role === "bot" && turn.view.runId === target)) {
      const failed = () => showToast({ tone: "error", text: "That version could not be opened. Try again." });
      showToast({ tone: "info", text: "That answer is in another version of this chat.", action: { label: "Show it", run: () => void show(thread.id, target).catch(failed) } });
    }
  }, [target, reached, feed, letGo, turns, thread, show]);
}
