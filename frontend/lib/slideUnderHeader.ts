import { DURATION_MS, EASING } from "./motionTokens";
import { motionIsReduced } from "./motion";

/** What sticks under the site's header (`under-header` in the stylesheet) and travels with it: what is marked, the head of a code block on a phone, and a drawing that follows its text. */
const STICKERS = "[data-under-header], .px-body .cb-h, .al-stage";

/**
 * Runs `toggle`, which shows or hides the header, and takes what sticks under it along. The stylesheet moves their sticking
 * place in one step; each one then starts from where it was drawn and slides there in the header's own time, on `transform`
 * alone. One that is not stuck has not moved, so nothing plays.
 */
export function slideUnderHeader(toggle: () => void): void {
  if (motionIsReduced()) return toggle();
  const stickers = [...document.querySelectorAll<HTMLElement>(STICKERS)];
  const drawnAt = stickers.map((element) => element.getBoundingClientRect().top);
  // A slide still running would be measured as part of the new place.
  for (const element of stickers) for (const slide of element.getAnimations()) slide.cancel();
  toggle();
  stickers.forEach((element, at) => {
    const moved = drawnAt[at] - element.getBoundingClientRect().top;
    if (Math.abs(moved) < 1) return;
    element.animate([{ transform: `translateY(${moved}px)` }, { transform: "none" }], { duration: DURATION_MS.base, easing: EASING.standard });
  });
}
