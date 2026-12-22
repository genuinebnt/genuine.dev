import { arriveAt } from "./arriveAt";
import { closeTopLayer } from "./layerHistory";
import { motionIsReduced } from "./motion";

function scrollToElement(element: HTMLElement, block: "start" | "center") {
  element.scrollIntoView({ behavior: motionIsReduced() ? "auto" : "smooth", block });
}

/** Scrolls to a heading, puts it in the address, and moves focus there so a keyboard reader carries on from it. */
export function jumpToHeading(id: string): void {
  const anchor = document.getElementById(id);
  if (!anchor) return;
  // The id sits on an empty anchor inside the heading; the heading is what clears the site's header (`scroll-margin`) and is read out.
  const heading = anchor.closest<HTMLElement>("h1, h2, h3, h4, h5, h6") ?? anchor;
  // A real fragment navigation, so the heading becomes `:target` and gets its underline. It replaces the entry, which would drop the
  // router's state with it: put that back, or Back to this page later finds an entry it cannot read.
  const routerState = history.state as unknown;
  location.replace(`#${id}`);
  history.replaceState(routerState, "");
  scrollToElement(heading, "start");
  arriveAt(id);
  if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
}

/** Scrolls to a passage the reader highlighted. */
export function jumpToHighlight(id: string): void {
  const mark = document.querySelector<HTMLElement>(`mark[data-hl="${CSS.escape(id)}"]`);
  if (mark) scrollToElement(mark, "center");
}

/** Goes to a place on this page from inside a sheet over it: the sheet leaves first, then the page moves. */
export function leaveSheetFor(jump: () => void): void {
  // The browser settles which heading is `:target` just after the pop it reports, so the jump waits for that task to end.
  void closeTopLayer().then(() => setTimeout(jump));
}
