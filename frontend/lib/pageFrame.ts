import { oncePageSettled } from "./pageSettled";
import { pageProgress, pageScroller, READING_TARGET_ID } from "./scrollProgress";

/** Where the page is, measured once a frame for everyone who follows it. */
export type PagePlace = {
  /** How far through the page the reader is, 0–100. */
  percent: number;
  /** How far down what scrolls is, in pixels. */
  top: number;
  /** How far down it can go. */
  most: number;
};

/**
 * What one part of the page does each frame. `read` measures and must not change anything; `write` gets what it measured and
 * must not measure. Everyone's reads come before anyone's writes, so the browser works out the page once and not once for each part.
 */
type Follower = { read: (place: PagePlace) => unknown; write: (seen: never, place: PagePlace) => void };

const followers = new Set<Follower>();
let frame = 0;
let growth: ResizeObserver | null = null;
let watched: Element | null = null;

function placeNow(): PagePlace {
  const box = pageScroller();
  return { percent: pageProgress(), top: box.scrollTop, most: box.scrollHeight - box.clientHeight };
}

function follow(some: Iterable<Follower>, place: PagePlace, later: (job: () => void) => void) {
  const seen = [...some].map((follower) => [follower, follower.read(place)] as const);
  later(() => {
    for (const [follower, value] of seen) if (followers.has(follower)) follower.write(value as never, place);
  });
}

// A scroll event comes before the frame's animation callbacks, so nothing has been changed in this frame yet and measuring is cheap.
const schedule = () => {
  if (frame) return;
  frame = -1;
  follow(followers, placeNow(), (write) => {
    frame = requestAnimationFrame(() => {
      frame = 0;
      write();
    });
  });
};

/** An article that grows moves the reader's place without a scroll: images, fonts and late blocks change how long it is. */
function watchArticle() {
  const article = document.getElementById(READING_TARGET_ID);
  if (article === watched) return;
  growth?.disconnect();
  watched = article;
  if (!article) return;
  growth ??= new ResizeObserver(schedule);
  growth.observe(article);
}

function start() {
  // Capture, because a pane's scroll does not bubble up to the window.
  window.addEventListener("scroll", schedule, { passive: true, capture: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("load", schedule);
}

function stop() {
  window.removeEventListener("scroll", schedule, { capture: true });
  window.removeEventListener("resize", schedule);
  window.removeEventListener("load", schedule);
  growth?.disconnect();
  watched = null;
  cancelAnimationFrame(frame);
  frame = 0;
}

/** Runs `read` then `write` as soon as the page has come in and once a frame while the page scrolls, resizes or grows. Returns how to stop. */
export function followPage<Seen>(read: (place: PagePlace) => Seen, write: (seen: Seen, place: PagePlace) => void): () => void {
  const follower: Follower = { read, write };
  if (followers.size === 0) start();
  followers.add(follower);
  const callOff = oncePageSettled(() => {
    watchArticle();
    follow([follower], placeNow(), (now) => now());
  });
  return () => {
    callOff();
    followers.delete(follower);
    if (followers.size === 0) stop();
  };
}
