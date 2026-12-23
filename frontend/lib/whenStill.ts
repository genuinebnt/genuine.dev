/** How long the page has to be still before what a scroll changed is stored. */
const STILL_MS = 150;

/**
 * Stores the last value given once no other has come for a moment, and at the latest when the page is left. For what changes in every
 * frame of a scroll and is only read after it: writing browser storage takes the time the next frame is drawn in.
 */
export function whenStill<Value>(store: (value: Value) => void) {
  let waiting: { value: Value } | null = null;
  let timer = 0;
  let leaving = false;
  const now = () => {
    window.clearTimeout(timer);
    const last = waiting;
    waiting = null;
    if (last) store(last.value);
  };
  return {
    later(value: Value) {
      waiting = { value };
      window.clearTimeout(timer);
      timer = window.setTimeout(now, STILL_MS);
      if (leaving) return;
      leaving = true;
      window.addEventListener("pagehide", now);
      // A phone may end a tab in the background without another word.
      document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && now());
    },
    now,
  };
}
