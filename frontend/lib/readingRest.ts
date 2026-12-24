/**
 * Whether a reader holds still over an article. On a phone what only decorates one (its cover, the flow of the progress line, what a
 * festival sends along it) comes to rest then: it kept the processor busy for as long as the page was open, while the eyes were on the
 * text. The next touch or scroll sets it going again. A figure that plays is what is being read, so it is never told to rest.
 */

/** How long nobody has touched or scrolled before the page counts as being read. */
const STILL_MS = 4000;
const ARTICLE = ".post-main, .wiki-article, .sn-one";
const SIGNS = ["scroll", "touchstart", "pointerdown", "keydown"] as const;

type Listener = (resting: boolean) => void;
const listeners = new Set<Listener>();
let resting = false;
let lastSign = 0;
let timer = 0;

function tell(now: boolean) {
  if (now === resting) return;
  resting = now;
  for (const listener of listeners) listener(now);
}

function check() {
  const left = lastSign + STILL_MS - performance.now();
  // One timer for a whole scroll, which says so many times a second.
  timer = left > 0 ? window.setTimeout(check, left) : 0;
  if (!timer) tell(document.querySelector(ARTICLE) !== null);
}

function onSign() {
  lastSign = performance.now();
  timer ||= window.setTimeout(check, STILL_MS);
  tell(false);
}

/** Calls `listener` each time the page comes to rest or wakes; returns what ends that. A mouse beside the text means a computer, which has the power to spare. */
export function onReadingRest(listener: Listener): () => void {
  if (!window.matchMedia("(pointer: coarse)").matches) return () => undefined;
  listeners.add(listener);
  if (listeners.size === 1) {
    for (const sign of SIGNS) window.addEventListener(sign, onSign, { passive: true, capture: true });
    onSign();
  } else if (resting) listener(true);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    for (const sign of SIGNS) window.removeEventListener(sign, onSign, { capture: true });
    window.clearTimeout(timer);
    timer = 0;
    resting = false;
  };
}
