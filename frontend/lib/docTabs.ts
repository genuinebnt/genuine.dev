import { motionIsReduced, motionScale } from "./motion";
import { DURATION_MS, EASING } from "./motionTokens";

const glides = new WeakMap<HTMLElement, Animation>();

/** Opens the panel of `tab` in a `:::tabs` block that shows one at a time, and brings the tab itself to the middle of a row that scrolls. */
export function openTab(tab: HTMLElement) {
  const block = tab.closest<HTMLElement>(".tabs-wrap");
  const row = tab.parentElement;
  if (!block || !row) return;
  const tabs = [...row.querySelectorAll<HTMLElement>(".tab")];
  const index = tabs.indexOf(tab);
  const before = block.offsetHeight;
  tabs.forEach((each) => {
    each.classList.toggle("active", each === tab);
    each.setAttribute("aria-selected", String(each === tab));
    each.tabIndex = each === tab ? 0 : -1;
  });
  block.querySelectorAll(":scope > .tab-panel").forEach((panel, i) => panel.classList.toggle("active", i === index));
  glideHeight(block, before);

  const [at, view] = [tab.getBoundingClientRect(), row.getBoundingClientRect()];
  row.scrollBy({ left: at.left + at.width / 2 - (view.left + view.width / 2), behavior: motionIsReduced() ? "instant" : "smooth" });
}

/** Panels differ in height, and the text below would jump by the difference under the finger that just pressed; it glides instead. */
function glideHeight(block: HTMLElement, before: number) {
  glides.get(block)?.cancel();
  const after = block.offsetHeight;
  if (before === after || motionIsReduced()) return;
  const clipped = { overflow: "clip" };
  glides.set(
    block,
    block.animate([{ height: `${before}px`, ...clipped }, { height: `${after}px`, ...clipped }], { duration: DURATION_MS.base * motionScale(), easing: EASING.standard }),
  );
}
