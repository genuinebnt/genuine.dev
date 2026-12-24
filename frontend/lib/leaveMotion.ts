import { useCallback, type RefObject } from "react";
import { motionIsReduced } from "./motion";

/** Longer than any leave animation, for the copy whose animation never reports its end (a hidden tab). */
const GIVE_UP_MS = 600;

/**
 * Menus, dialogs and toasts leave instead of vanishing (M137). React removes the element at once, so a still copy
 * takes its place for the length of the exit: it can't be focused, pressed or found by a screen reader, and the
 * component's own state is never held open for an animation.
 *
 * Only for what can also leave by itself (a toast, a hover card): what a press takes away leaves without it (`pressMotion`).
 *
 * A ref callback: `<div ref={leaveMotion}>`, or `useLeaveRef(ref)` where the element already has a ref.
 */
export function leaveMotion(node: HTMLElement | null) {
  if (!node) return;
  return () => leaveCopy(node);
}

export function useLeaveRef<T extends HTMLElement>(ref: RefObject<T | null>) {
  return useCallback(
    (node: T | null) => {
      if (!node) return;
      ref.current = node;
      return () => {
        ref.current = null;
        leaveCopy(node);
      };
    },
    [ref],
  );
}

const leavingByItself = new WeakSet<Node>();

/** Whether this element's own ref already sees to its way out, so `pressMotion` leaves it alone. */
export const leavesByItself = (node: Node) => leavingByItself.has(node);

/**
 * A copy to look at only: nothing in it can be focused, pressed, submitted or found by a screen reader. It keeps its roles, because the
 * stylesheet goes by them (`.k-mi[role]`) and the copy must look like what it stands for. A script asks `isLayerOpen` what is open.
 */
export function stillCopy(node: HTMLElement): HTMLElement {
  const copy = node.cloneNode(true) as HTMLElement;
  for (const element of [copy, ...copy.querySelectorAll<HTMLElement>("[id], [name], [data-tile]")]) {
    for (const name of ["id", "name", "data-tile"]) element.removeAttribute(name);
  }
  copy.hidden = false;
  copy.classList.add("k-leaving");
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  return copy;
}

/** Whether something that matches `selector` (a menu, a dialog) is open on the page. One that is on its way out is not. */
export const isLayerOpen = (selector: string) => [...document.querySelectorAll(selector)].some((layer) => !layer.closest(".k-leaving"));

function leaveCopy(node: HTMLElement) {
  leavingByItself.add(node);
  const { parentNode: parent, nextSibling: next } = node;
  // Without animations (tests, Reduce motion) the element just goes.
  if (!parent || typeof node.animate !== "function" || motionIsReduced()) return;
  queueMicrotask(() => {
    // Still there: the ref was only moved. Parent gone too: the whole page is changing.
    if (node.isConnected || !parent.isConnected) return;
    const copy = stillCopy(node);
    parent.insertBefore(copy, next?.isConnected ? next : null);
    dropOnceFaded(copy);
  });
}

/** Takes a still copy away once the stylesheet's exit (`.k-leaving`) has played. */
export function dropOnceFaded(copy: HTMLElement) {
  const drop = () => copy.remove();
  copy.addEventListener("animationend", (event) => event.target === copy && drop());
  setTimeout(drop, GIVE_UP_MS);
}
