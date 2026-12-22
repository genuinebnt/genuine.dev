/**
 * Calls `onPress` for a press that lands where `isInside` says is outside, and returns the undo: how a menu closes when
 * someone presses elsewhere. A mouse or pen counts as it goes down; a finger only once it lifts, so a swipe that scrolls
 * the page leaves the menu open. Pointer events, because iOS sends no mouse events for a tap on something that is not
 * itself clickable.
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
  // On the way down, so nothing in the page can keep a press from being seen.
  document.addEventListener("pointerdown", down, true);
  document.addEventListener("pointerup", up, true);
  document.addEventListener("pointercancel", cancel, true);
  return () => {
    document.removeEventListener("pointerdown", down, true);
    document.removeEventListener("pointerup", up, true);
    document.removeEventListener("pointercancel", cancel, true);
  };
}
