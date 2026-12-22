/** The script-driven parts of the board's motion: the glide of a moved block and the look at an off-screen target. */
import { DURATION_MS, EASING } from "../../../lib/motionTokens";
import { motionIsReduced, motionScale } from "../../../lib/motion";

/** Scrolls a target into view when it is off screen; without movement for a reader who asked for none. */
export function lookAt(element: HTMLElement) {
  const box = element.getBoundingClientRect();
  if (box.top >= 80 && box.bottom <= window.innerHeight - 80) return;
  element.scrollIntoView({ block: "center", behavior: motionIsReduced() ? "auto" : "smooth" });
}

/** Slides an element from where it was to where it is now (FLIP): only its transform moves. */
export function glideFrom(element: HTMLElement, top: number) {
  const by = top - element.getBoundingClientRect().top;
  if (Math.abs(by) < 2 || motionIsReduced() || typeof element.animate !== "function") return;
  element.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: DURATION_MS.slow * motionScale(), easing: EASING.standard });
}

/** Adds a class for one animation or a still moment, then takes it off. */
export function showFor(element: HTMLElement | null, name: string, ms: number) {
  if (!element) return;
  element.classList.remove(name);
  void element.offsetWidth;
  element.classList.add(name);
  window.setTimeout(() => element.classList.remove(name), ms);
}
