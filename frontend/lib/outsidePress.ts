/** What a menu or a field of its own opens at the end of the page: outside it in the markup, but a press there is still inside it. */
const OPENED_FROM_INSIDE = ".k-menu, .k-cal-scrim";

/** Whether `target` is in `element`, or in a list, calendar or colour picker that is open from inside it. */
export function isWithin(element: Element | null, target: Element): boolean {
  if (!element) return false;
  if (element.contains(target)) return true;
  return target.closest(OPENED_FROM_INSIDE) !== null && element.querySelector("[aria-expanded=true]:is([aria-haspopup], [role=combobox])") !== null;
}

/**
 * Calls `onPress` for a press that lands where `isInside` says is outside, and returns the undo: how a menu closes when
 * someone presses elsewhere. A mouse or pen counts as it goes down; a finger only once it lifts, so a swipe that scrolls
 * the page leaves the menu open. Pointer events, because iOS sends no mouse events for a tap on something that is not
 * itself clickable. A press in an embedded page (a video, a drawing's sandbox) is only seen here as the focus going there.
 */
export function onOutsidePress(isInside: (target: Element) => boolean, onPress: () => void): () => void {
  let finger: number | null = null;
  const down = (event: PointerEvent) => {
    finger = null;
    if (!(event.target instanceof Element) || isInside(event.target)) return;
    if (event.pointerType === "touch") finger = event.pointerId;
    else onPress();
  };
  const up = (event: PointerEvent) => {
    if (event.pointerId !== finger) return;
    finger = null;
    onPress();
  };
  // The browser took the finger over to scroll or zoom, so it was not a press.
  const cancel = (event: PointerEvent) => {
    if (event.pointerId === finger) finger = null;
  };
  const left = () => {
    const frame = document.activeElement;
    if (frame instanceof HTMLIFrameElement && !isInside(frame)) onPress();
  };
  // On the way down, so nothing in the page can keep a press from being seen.
  document.addEventListener("pointerdown", down, true);
  document.addEventListener("pointerup", up, true);
  document.addEventListener("pointercancel", cancel, true);
  window.addEventListener("blur", left);
  return () => {
    window.removeEventListener("blur", left);
    document.removeEventListener("pointerdown", down, true);
    document.removeEventListener("pointerup", up, true);
    document.removeEventListener("pointercancel", cancel, true);
  };
}
