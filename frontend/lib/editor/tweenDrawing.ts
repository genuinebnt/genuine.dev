import { motionIsReduced, motionScale } from "../motion";

/**
 * Moving a drawing from one layout to the next (board AskDrawing.html): every part keeps its name (`data-part`), so when a box is
 * added the others slide to make room instead of the picture blinking.
 */

const NUMBER = /-?\d+(?:\.\d+)?/g;
/** The attributes a layout sets; any other difference is a difference in looks and changes at once. */
const PLACES = ["x", "y", "width", "height", "d", "viewBox"];
const SHAPES = "rect, path, text";
const MOVE_MS = 480;

/** The values between two strings that differ only in their numbers, or `null` when they are not two states of one thing. */
export function between(from: string, to: string): ((share: number) => string) | null {
  if (from.replace(NUMBER, "#") !== to.replace(NUMBER, "#")) return null;
  const start = (from.match(NUMBER) ?? []).map(Number);
  const end = (to.match(NUMBER) ?? []).map(Number);
  return (share) => {
    let at = 0;
    return to.replace(NUMBER, () => {
      const value = start[at] + (end[at] - start[at]) * share;
      at += 1;
      return String(Math.round(value * 100) / 100);
    });
  };
}

type Step = (share: number) => void;

function moves(was: Element, now: Element): Step[] {
  return PLACES.flatMap((name) => {
    const [from, to] = [was.getAttribute(name), now.getAttribute(name)];
    if (from === null || to === null || from === to) return [];
    const value = between(from, to);
    return value ? [(share: number) => now.setAttribute(name, value(share))] : [];
  });
}

const partsOf = (svg: SVGSVGElement) => new Map([...svg.querySelectorAll<SVGGElement>("[data-part]")].map((part) => [part.dataset.part ?? "", part]));

/** The strip showing now: a figure holds one layout for a wide column and one for a narrow one. */
export function shownStrip(host: HTMLElement): HTMLElement | null {
  const strips = [...host.querySelectorAll<HTMLElement>(".fig-strip")];
  return strips.find((strip) => strip.getClientRects().length > 0) ?? strips[0] ?? null;
}

/** Moves the drawing in `now` from where `was` had it. Returns the way to stop, which leaves it where it is. */
export function tweenDrawing(was: HTMLElement, now: HTMLElement): () => void {
  const [before, after] = [was.querySelector("svg"), now.querySelector("svg")];
  if (!before || !after || motionIsReduced()) return () => {};
  const [old, parts] = [partsOf(before), partsOf(after)];
  const fade = (part: Element, keyframes: Keyframe[]) => part.animate(keyframes, { duration: MOVE_MS * motionScale(), easing: "ease-out", fill: "both" });

  const steps = moves(before, after);
  const [from, to] = [was, now].map((strip) => strip.style.getPropertyValue("--fig-w"));
  const width = between(from, to);
  if (width && from !== to) steps.push((share) => now.style.setProperty("--fig-w", width(share)));
  for (const [name, part] of parts) {
    const earlier = old.get(name);
    if (!earlier) {
      fade(part, [{ opacity: 0 }, { opacity: 1 }]);
      continue;
    }
    const shapes = [...earlier.querySelectorAll(SHAPES)];
    [...part.querySelectorAll(SHAPES)].forEach((shape, index) => {
      if (shapes[index]?.tagName === shape.tagName) steps.push(...moves(shapes[index], shape));
    });
  }
  const leaving = [...old].filter(([name]) => !parts.has(name)).map(([, part]) => part);
  for (const part of leaving) {
    part.removeAttribute("data-part");
    after.prepend(part);
    fade(part, [{ opacity: 1 }, { opacity: 0 }]).onfinish = () => part.remove();
  }
  if (steps.length === 0) return () => {};

  const started = performance.now();
  const duration = MOVE_MS * motionScale();
  let frame = 0;
  const step = (time: number) => {
    const done = Math.min(1, Math.max(0, (time - started) / duration));
    const share = 1 - (1 - done) ** 4;
    for (const move of steps) move(share);
    if (done < 1) frame = requestAnimationFrame(step);
  };
  step(started);
  return () => cancelAnimationFrame(frame);
}
