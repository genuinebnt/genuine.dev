/**
 * Work a page starts that does not have to show while the page is coming in. The browser moves the title of a page change on the same
 * thread that runs this work, so anything done during the change holds the title still and then makes it jump.
 */

const MOVING = ":active-view-transition";
/** How much of a frame the waiting work may take: a reader often scrolls as soon as the page is there. */
const FRAME_SHARE_MS = 6;

type Job = { run: () => void };
const waiting = new Set<Job>();
let frame = 0;

/** Whether a change of page or of look is playing. A browser that cannot say is taken to be still. */
function pageIsMoving(): boolean {
  return typeof CSS !== "undefined" && CSS.supports?.(`selector(${MOVING})`) && document.documentElement.matches(MOVING);
}

function workThrough() {
  frame = 0;
  if (!pageIsMoving()) {
    const until = performance.now() + FRAME_SHARE_MS;
    for (const job of waiting) {
      waiting.delete(job);
      job.run();
      if (performance.now() > until) break;
    }
  }
  if (waiting.size > 0) frame = requestAnimationFrame(workThrough);
}

/** Runs `run` once the page has come in: at once when nothing is moving, else a little in each frame after it. Returns how to call it off. */
export function oncePageSettled(run: () => void): () => void {
  if (!pageIsMoving()) {
    run();
    return () => undefined;
  }
  const job = { run };
  waiting.add(job);
  frame ||= requestAnimationFrame(workThrough);
  return () => void waiting.delete(job);
}
