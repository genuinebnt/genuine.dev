/**
 * Runs `run` once the browser has nothing better to do, and after `limitMs` at the latest. Returns how to call it off.
 *
 * The limit is a timer of our own: WebKit can lose the `timeout` of an idle callback (bug 320787) and then never calls it, and older
 * Safari has no idle callbacks at all.
 */
export function whenIdle(run: () => void, limitMs: number): () => void {
  const hasIdle = "requestIdleCallback" in window;
  let idle = 0;
  const callOff = () => {
    window.clearTimeout(limit);
    if (hasIdle) window.cancelIdleCallback(idle);
  };
  const go = () => {
    callOff();
    run();
  };
  const limit = window.setTimeout(go, limitMs);
  if (hasIdle) idle = window.requestIdleCallback(go);
  return callOff;
}
