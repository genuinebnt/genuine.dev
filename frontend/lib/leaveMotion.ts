import { useCallback, type RefObject } from "react";
import { motionIsReduced } from "./motion";

/** Longer than any leave animation, for the copy whose animation never reports its end (a hidden tab). */
const GIVE_UP_MS = 600;

/**
 * Menus, dialogs and toasts leave instead of vanishing (M137). React removes the element at once, so a still copy
 * takes its place for the length of the exit: it can't be focused, pressed or found by a screen reader, and the
 * component's own state is never held open for an animation.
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

function leaveCopy(node: HTMLElement) {
  const { parentNode: parent, nextSibling: next } = node;
  // Without animations (tests, Reduce motion) the element just goes.
  if (!parent || typeof node.animate !== "function" || motionIsReduced()) return;
  queueMicrotask(() => {
    // Still there: the ref was only moved. Parent gone too: the whole page is changing.
    if (node.isConnected || !parent.isConnected) return;
    const copy = node.cloneNode(true) as HTMLElement;
    for (const element of [copy, ...copy.querySelectorAll<HTMLElement>("[id], [role], [data-tile]")]) {
      element.removeAttribute("id");
      element.removeAttribute("role");
      element.removeAttribute("data-tile");
    }
    copy.classList.add("k-leaving");
    copy.inert = true;
    copy.setAttribute("aria-hidden", "true");
    parent.insertBefore(copy, next?.isConnected ? next : null);
    const drop = () => copy.remove();
    copy.addEventListener("animationend", (event) => event.target === copy && drop());
    setTimeout(drop, GIVE_UP_MS);
  });
}
