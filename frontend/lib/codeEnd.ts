import { motionIsReduced } from "./motion";

/** A listing longer than this is several screens of a phone. */
const LONG_LISTING_LINES = 60;

/** Gives every long listing a button that goes to its end: nothing is folded away, and nobody has to swipe past what they do not read. */
export function attachCodeEnds(root: HTMLElement): () => void {
  const buttons = [...root.querySelectorAll<HTMLElement>(".cb")].flatMap((block) => {
    const space = block.querySelector(".cb-h .sp");
    if (!space || block.querySelectorAll(".ln").length <= LONG_LISTING_LINES) return [];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cb-cp cb-end";
    button.textContent = "End ↓";
    button.setAttribute("aria-label", "End ↓, skip this listing");
    // The last lines and the text after them share the screen, so it is clear where one has landed.
    button.addEventListener("click", () => {
      window.scrollBy({ top: block.getBoundingClientRect().bottom - window.innerHeight / 2, behavior: motionIsReduced() ? "instant" : "smooth" });
    });
    space.after(button);
    return [button];
  });
  return () => buttons.forEach((button) => button.remove());
}
