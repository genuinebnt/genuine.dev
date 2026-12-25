import { useCallback, useEffect, useRef, type RefObject } from "react";
import { motionIsReduced } from "../../../lib/motion";
import { scrollerOf } from "../../../lib/scroller";
import { showToast } from "../../../lib/toast";
import { useAssistantThread } from "./AssistantProvider";
import type { ChatRoom } from "./useAssistant";

/** Left free above the answer, so the end of its question shows too. */
const ROOM_ABOVE = 44;
/** Answers above it are still being drawn for about this long after a conversation opens, and each one moves it. */
const DRAWING_MS = 2000;
/** As long as the light in _assistant.scss. */
const LIT_MS = 2400;

/** How far `part` is below the top edge of `box`. */
const below = (box: HTMLElement, part: HTMLElement) => part.getBoundingClientRect().top - box.getBoundingClientRect().top;

/** Keeps `answer` at the top of `box` until what is above it has been drawn or the owner moves the chat themselves. */
function holdAtTop(box: HTMLElement, answer: HTMLElement): () => void {
  const align = () => void (box.scrollTop += below(box, answer) - ROOM_ABOVE);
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

/** Slides `box` until `part` is `at` pixels below its top edge. */
const slide = (box: HTMLElement, part: HTMLElement, at: number) => box.scrollBy({ top: below(box, part) - at, behavior: motionIsReduced() ? "instant" : "smooth" });

/** Puts the reading place on `part`, so a screen reader goes on from there as well. */
const readFrom = (part: HTMLElement) => part.focus({ preventScroll: true });

/** Lights `answer` for a moment. */
function light(answer: HTMLElement) {
  answer.dataset.lit = "";
  window.setTimeout(() => delete answer.dataset.lit, LIT_MS);
  answer.tabIndex = -1;
  readFrom(answer);
}

/** Tells `left` when `part` has gone out of sight in `box`, and `back` when it is seen again. */
function watchLeaving(box: HTMLElement, part: HTMLElement, left: () => void, back: () => void): () => void {
  let gone = false;
  const sight = new IntersectionObserver(
    (seen) => {
      const inView = seen.at(-1)?.isIntersecting ?? true;
      if (!inView && !gone) {
        gone = true;
        left();
      } else if (inView && gone) {
        sight.disconnect();
        back();
      }
    },
    { root: box },
  );
  sight.observe(part);
  return () => sight.disconnect();
}

/**
 * Takes the chat in `feed` to an answer: the one a conversation was opened at, or the one a quoted line of this chat replies
 * to. From a quoted line there is a way back while that line is out of sight. `letGo` stops the chat from following its own end.
 */
export function useGoToAnswer(feed: RefObject<HTMLElement | null>, room: ChatRoom, letGo: () => void) {
  const { target, reached, turns, showVersion, openThread, thread, setWayBack } = useAssistantThread();
  const stop = useRef<(() => void) | undefined>(undefined);
  const forget = useCallback(() => {
    stop.current?.();
    stop.current = undefined;
    setWayBack((way) => (way?.room === room ? null : way));
  }, [room, setWayBack]);
  // The way back belongs to the conversation that was on screen.
  const conversation = thread?.id;
  useEffect(() => forget, [conversation, forget]);

  const show = useCallback(
    async (id: string, run: string) => {
      await showVersion(run);
      await openThread(id, run);
    },
    [showVersion, openThread],
  );

  useEffect(() => {
    if (!target || !feed.current) return;
    const { run, from } = target;
    // A conversation opened from the list is shown by the page or the panel; the editor's tab only follows its own lines.
    if (from ? !feed.current.contains(from) : room === "editor") return;
    reached();
    const box = scrollerOf(feed.current);
    const answer = feed.current.querySelector<HTMLElement>(`[data-run="${CSS.escape(run)}"]`);
    if (answer) {
      letGo();
      forget();
      if (from) {
        const at = below(box, from);
        const go = () => {
          slide(box, from, at);
          readFrom(from);
        };
        stop.current = watchLeaving(box, from, () => setWayBack({ room, go }), forget);
        slide(box, answer, ROOM_ABOVE);
      } else {
        stop.current = holdAtTop(box, answer);
      }
      light(answer);
    } else if (thread && !turns.some((turn) => turn.role === "bot" && turn.view.runId === run)) {
      const failed = () => showToast({ tone: "error", text: "That version could not be opened. Try again." });
      showToast({ tone: "info", text: "That answer is in another version of this chat.", action: { label: "Show it", run: () => void show(thread.id, run).catch(failed) } });
    }
  }, [target, reached, feed, room, letGo, forget, turns, thread, show, setWayBack]);
}
