/** Without a word from the browser on when it is idle, a page is taken to have settled by then. */
const SETTLED_MS = 2500;

/** Runs `work` once the page has nothing better to do. Returns how to call it off. */
export function whenIdle(work: () => void): () => void {
  // Safari has no requestIdleCallback.
  if (!("requestIdleCallback" in window)) {
    const timer = globalThis.setTimeout(work, SETTLED_MS);
    return () => globalThis.clearTimeout(timer);
  }
  const idle = window.requestIdleCallback(work);
  return () => window.cancelIdleCallback(idle);
}
