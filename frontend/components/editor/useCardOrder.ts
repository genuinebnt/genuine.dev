import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { motionIsReduced, motionScale } from "../../lib/motion";
import { DURATION_MS, EASING } from "../../lib/motionTokens";

const placesOf = (cards: HTMLElement[]) => cards.map((card) => card.getBoundingClientRect());

/** Moves each card from where it was to where it now stands. */
export function glide(cards: HTMLElement[], was: (DOMRect | undefined)[]) {
  if (motionIsReduced()) return;
  for (const card of cards) for (const moving of card.getAnimations()) if (moving.id === "glide") moving.cancel();
  for (const [at, now] of placesOf(cards).entries()) {
    const from = was[at];
    if (!from || (from.x === now.x && from.y === now.y)) continue;
    cards[at].animate([{ transform: `translate(${from.x - now.x}px, ${from.y - now.y}px)` }, { transform: "none" }], { id: "glide", duration: DURATION_MS.base * motionScale(), easing: EASING.standard });
  }
}

/** Where the card in the middle of a drag belongs: the place whose centre is nearest to its own. */
function nearest(places: DOMRect[], x: number, y: number, first: number): number {
  let best = first;
  let least = Infinity;
  for (let at = first; at < places.length; at += 1) {
    const { left, top, width, height } = places[at];
    const away = Math.hypot(left + width / 2 - x, top + height / 2 - y);
    if (away < least) [best, least] = [at, away];
  }
  return best;
}

type Drag = {
  cards: HTMLElement[];
  onMove: () => void;
  /** Writes the new order; `false` when that changes nothing. */
  onDrop: (from: number, to: number) => boolean;
  onCancel: () => void;
};

/**
 * Dragging one card among others, in rows and columns: it follows the pointer, and the others make room by really changing places,
 * so cards of any size land where they will stand. Escape puts everything back.
 */
export function useCardOrder() {
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  return useCallback((event: ReactPointerEvent<HTMLElement>, from: number, first: number, { cards, onMove, onDrop, onCancel }: Drag) => {
    if (event.button !== 0 || stop.current) return;
    const grip = event.currentTarget;
    const dragged = cards[from];
    const list = dragged.parentElement;
    if (!list) return;
    const { pointerId, clientX: startX, clientY: startY } = event;
    const places = placesOf(cards);
    const scrolled = list.getBoundingClientRect();
    const after = cards.at(-1)?.nextSibling ?? null;
    let to = from;
    grip.setPointerCapture(pointerId);
    list.dataset.sorting = "";
    dragged.dataset.dragged = "";

    const arrange = (at: number) => {
      const others = cards.filter((card) => card !== dragged);
      const was = placesOf(others);
      const order = [...others.slice(0, at), dragged, ...others.slice(at)];
      for (const card of order) if (card.parentElement === list) list.insertBefore(card, after);
      glide(others, was);
    };
    const follow = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return;
      // The page can scroll while the card is held.
      const now = list.getBoundingClientRect();
      const left = places[from].left + move.clientX - startX;
      const top = places[from].top + move.clientY - startY;
      const at = nearest(places, left + places[from].width / 2 - now.x + scrolled.x, top + places[from].height / 2 - now.y + scrolled.y, first);
      if (at !== to) {
        to = at;
        arrange(at);
      }
      dragged.style.transform = "none";
      const stands = dragged.getBoundingClientRect();
      dragged.style.transform = `translate(${left - stands.left}px, ${top - stands.top}px)`;
      onMove();
    };
    const end = (drop: boolean) => {
      stop.current?.();
      if (drop && to !== from && onDrop(from, to)) return;
      const was = placesOf(cards);
      arrange(from);
      dragged.style.transform = "";
      glide(cards, was);
      onCancel();
    };
    const up = (lift: PointerEvent) => lift.pointerId === pointerId && end(true);
    const lost = (lift: PointerEvent) => lift.pointerId === pointerId && end(false);
    const key = (press: KeyboardEvent) => {
      if (press.key !== "Escape") return;
      press.preventDefault();
      press.stopPropagation();
      end(false);
    };
    grip.addEventListener("pointermove", follow);
    grip.addEventListener("pointerup", up);
    grip.addEventListener("pointercancel", lost);
    document.addEventListener("keydown", key, true);
    stop.current = () => {
      stop.current = null;
      grip.removeEventListener("pointermove", follow);
      grip.removeEventListener("pointerup", up);
      grip.removeEventListener("pointercancel", lost);
      document.removeEventListener("keydown", key, true);
      delete list.dataset.sorting;
      delete dragged.dataset.dragged;
    };
  }, []);
}
