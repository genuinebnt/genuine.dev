const OPENED = "festival:box";

/**
 * A box that moves by itself (`components/FestivalLayer.tsx`) says when it comes and when it goes: ⌘K, a sheet, the assistant and its
 * answers are outside the page the drawings keep an eye on, and watching all of them for changes would mean waking at every word of an answer.
 */
export function announceBox() {
  document.dispatchEvent(new Event(OPENED));
}

/** Calls back whenever such a box came or went, until the function it returns is called. */
export function onBoxes(changed: () => void) {
  document.addEventListener(OPENED, changed);
  return () => document.removeEventListener(OPENED, changed);
}
