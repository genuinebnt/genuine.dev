import { dropOnceFaded, leavesByItself, stillCopy } from "./leaveMotion";
import { motionIsReduced, motionScale } from "./motion";
import { DURATION_MS, EASING } from "./motionTokens";
import { isTyping } from "./shortcuts";

/**
 * What a press brings in rises into place, and what it takes away folds up, wherever it is on the site. It watches the page itself,
 * so a tab, a form, a result or a row that somebody adds later moves like the others without asking for it.
 *
 * A part that has motion of its own keeps that one. Three things stay still on purpose: what someone types is answered in place
 * (a list that moved on every letter could not be read), a page as it loads is shown at once, and small parts (a label, an icon) swap.
 */

/** Below this area, in px², a change is a label, a button or a tab swapping, which reads better in one step. */
export const SMALLEST_AREA = 5000;

/** A taller part that goes would drag the page a long way: it goes at once. */
export const TALLEST_FOLD_PX = 640;

/** Copying more than this takes longer than a frame. */
const LARGEST_COPY = 800;
/** More rows than this going together (a folded function, a filter) are one change, and go at once. */
const MOST_FOLDS = 12;

/** Texts being written, and parts that see to their own motion: words as they stream in, the results under a search box. */
const OWN_MOTION = ".ProseMirror, .cm-editor, .k-leaving, [data-own-motion]";

/** A copy of one of these would load or play again, or show nothing. */
const NOT_COPIED = "iframe, video, audio, canvas, object, embed";

const RISE_PX = 6;

/** Whether what follows this key answers a press (a shortcut, Enter, Escape) and not typing or walking along a list. */
export function keyActs(key: { key: string; ctrlKey: boolean; metaKey: boolean }, typing: boolean): boolean {
  if (key.key.startsWith("Arrow")) return false;
  if (!typing || key.ctrlKey || key.metaKey) return true;
  return key.key === "Enter" || key.key === "Escape" || key.key === "Tab";
}

/** Whether something that stood in `parent` can fold up there: only where it had the row to itself, so what follows moves up behind it. */
export function foldsIn(parent: { display: string; flexDirection: string; gridTemplateColumns: string }, fillsRow: boolean): boolean {
  if (parent.display.endsWith("flex")) return parent.flexDirection.startsWith("column");
  if (parent.display.endsWith("grid")) return fillsRow || parent.gridTemplateColumns.trim().split(/\s+/).length === 1;
  return ["block", "flow-root", "list-item"].includes(parent.display);
}

/** A part is an element of the page, or a whole drawing. The shapes inside a drawing are not. */
const isPart = (node: Node): node is HTMLElement => node instanceof HTMLElement || (node instanceof SVGSVGElement && !(node.parentNode instanceof SVGElement));
/** Large enough to be worth it, and where it can be seen. */
const isWorthMoving = ({ width, height, top, bottom }: DOMRect) => width * height >= SMALLEST_AREA && bottom > 0 && top < window.innerHeight;
const isSameKind = (a: Element, b: Element) => a.tagName === b.tagName && String(a.className) === String(b.className);
const looksLike = (a: Element, b: Element) => isSameKind(a, b) && a.textContent === b.textContent;

/** The one part of this kind that stood where `part` stands now. Among several (rows of a list) none is the one it replaced. */
const placeTaken = (part: Element, now: Element[], before: Element[]) => {
  const alike = before.filter((other) => isSameKind(other, part));
  return alike.length === 1 && now.filter((other) => isSameKind(other, part)).length === 1 ? alike[0] : undefined;
};

/** How far into a part that was drawn again the search for what is new goes, and how many pieces it may have: a list or a file is one. */
const DEEPEST = 6;
const MOST_PIECES = 12;

/**
 * What is new in a part that took the place of `was`. A view that is drawn again as a whole, with its title and its filters as they
 * were, would blink all over; only what differs in it moves.
 */
export function whatIsNew(part: HTMLElement, was: Element | undefined, depth = 0): HTMLElement[] {
  if (!was) return [part];
  if (looksLike(part, was)) return [];
  const [now, before] = [[...part.children], [...was.children]];
  if (depth === DEEPEST || now.length === 0 || now.length > MOST_PIECES) return [part];
  const fresh = now.flatMap((child) => {
    if (before.some((other) => looksLike(other, child))) return [];
    return child instanceof HTMLElement ? whatIsNew(child, placeTaken(child, now, before), depth + 1) : [];
  });
  // Nothing in it stayed, or only its own words changed: it is the whole part that is new.
  return fresh.length === 0 || now.every((child) => fresh.includes(child as HTMLElement)) ? [part] : fresh;
}
const timing = () => ({ duration: DURATION_MS.base * motionScale(), easing: EASING.standard });

type Gone = { part: HTMLElement; parent: HTMLElement; next: Node | null };

/**
 * What a batch of changes added and took away, outermost parts only; showing and hiding with the `hidden` attribute counts as well.
 * Something that was only moved is neither.
 */
function sortOut(records: MutationRecord[]): { came: HTMLElement[]; gone: Gone[] } {
  const came = new Set<HTMLElement>();
  const gone = new Map<HTMLElement, Gone>();
  const flipped = new Set<Node>();
  const arrives = (node: Node) => {
    if (isPart(node) && !gone.delete(node)) came.add(node);
  };
  const goes = (node: Node, parent: Node | null, next: Node | null) => {
    if (isPart(node) && !came.delete(node) && parent && isPart(parent)) gone.set(node, { part: node, parent, next });
  };
  for (const { type, target, oldValue, addedNodes, removedNodes, nextSibling } of records) {
    if (type === "attributes") {
      // Flipped more than once: the first record holds what it was before all of it.
      if (flipped.has(target)) continue;
      flipped.add(target);
      const isHidden = (target as HTMLElement).hasAttribute("hidden");
      if (isHidden === (oldValue !== null)) continue;
      if (isHidden) goes(target, target.parentNode, target);
      else arrives(target);
      continue;
    }
    removedNodes.forEach((node) => goes(node, target, nextSibling));
    addedNodes.forEach(arrives);
  }
  return {
    came: [...came].filter((part) => part.isConnected && !(part.parentElement && came.has(part.parentElement))),
    gone: [...gone.values()].filter(({ part, parent }) => parent.isConnected && (!part.isConnected || part.hasAttribute("hidden"))),
  };
}

const SHOWS_ARRIVAL = /opacity|transform|translate|scale|size|height|width|rows|columns/;

/** An entrance of its own, and not a loop or a colour that changes. */
const isEntrance = (animation: Animation) =>
  animation.effect?.getComputedTiming().iterations !== Infinity && !("transitionProperty" in animation && !SHOWS_ARRIVAL.test(String(animation.transitionProperty)));

/** Whether a part or the row of things in it already plays an entrance, or a change of page carries it (React names those for the time it takes). */
const movesAlready = (part: HTMLElement) =>
  part.style.viewTransitionName !== "" ||
  part.getAnimations({ subtree: true }).some((animation) => {
    const target = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
    return (target === part || target?.parentElement === part) && isEntrance(animation);
  });

function arrive(part: HTMLElement) {
  // A layer over the page is placed by its owner, who may be measuring it: it only fades.
  const isLayer = ["fixed", "absolute"].includes(getComputedStyle(part).position);
  part.animate([{ opacity: 0, ...(!isLayer && { translate: `0 ${RISE_PX}px` }) }, {}], timing());
}

const canBeCopied = (part: HTMLElement) => !part.querySelector(NOT_COPIED) && part.getElementsByTagName("*").length <= LARGEST_COPY;

/** A layer fades out where it was. Anything else folds up, and what stood below it follows. */
function leave({ part, parent, next }: Gone) {
  if (!parent.checkVisibility()) return;
  const copy = stillCopy(part);
  parent.insertBefore(copy, next?.isConnected ? next : null);
  const style = getComputedStyle(copy);
  const box = copy.getBoundingClientRect();
  if (!isWorthMoving(box)) return copy.remove();
  if (["fixed", "absolute"].includes(style.position)) return dropOnceFaded(copy);
  const around = getComputedStyle(parent);
  if (!foldsIn(around, box.width > parent.clientWidth * 0.9) || style.float !== "none" || box.height > TALLEST_FOLD_PX) return copy.remove();
  copy.classList.add("k-folding");
  // The gap after it closes with it, or everything below would still jump by that much at the end.
  const gap = around.display.endsWith("flex") ? parseFloat(around.rowGap) || 0 : 0;
  const fold = copy.animate(
    [
      { blockSize: `${box.height}px` },
      { blockSize: "0px", paddingBlock: "0px", borderBlockWidth: "0px", marginBlock: `0px ${-gap}px`, opacity: 0 },
    ],
    timing(),
  );
  fold.onfinish = fold.oncancel = () => copy.remove();
}

/** A view transition carries what changes now, and the time it has is short: nothing else may start. */
const changesAsOne = () => Boolean((document as Document & { activeViewTransition?: unknown }).activeViewTransition);

/** Starts watching; returns what stops it. */
export function watchPresses(): () => void {
  let acting = false;
  let path = window.location.pathname;

  const onPress = () => {
    acting = true;
  };
  const onKey = (event: KeyboardEvent) => {
    acting = keyActs(event, isTyping(event.target));
  };

  const observer = new MutationObserver((records) => {
    if (path !== window.location.pathname) {
      // Another page: it arrives as a whole (`PageTransition`), and what it loads after that is shown at once.
      path = window.location.pathname;
      acting = false;
    }
    if (!acting || motionIsReduced() || changesAsOne()) return;
    const { came, gone } = sortOut(records);
    const large = came.filter((part) => !part.closest(OWN_MOTION) && isWorthMoving(part.getBoundingClientRect()));
    const arriving = large
      .filter((part) => !movesAlready(part))
      .filter((part) => !gone.some((was) => looksLike(was.part, part)))
      .flatMap((part) => {
        const before = gone.filter((was) => was.parent === part.parentElement).map((was) => was.part);
        return whatIsNew(part, placeTaken(part, came.filter((other) => other.parentElement === part.parentElement), before));
      })
      .filter((part) => isWorthMoving(part.getBoundingClientRect()) && !movesAlready(part));
    const filled = new Set(large.map((part) => part.parentElement));
    // Closed and opened again at once: the new one takes the place of the one still folding up.
    for (const parent of filled) parent?.querySelectorAll(":scope > .k-folding").forEach((copy) => copy.remove());
    arriving.forEach(arrive);
    // Something else stands in its place now, and its arrival is the motion; or the same part was only drawn again.
    const isReplaced = ({ part, parent }: Gone) => filled.has(parent) || came.some((other) => other.parentElement === parent && other.tagName === part.tagName && other.className === part.className);
    const leaving = gone.filter((was) => !isReplaced(was) && !was.part.matches(OWN_MOTION) && !was.parent.closest(OWN_MOTION) && !leavesByItself(was.part) && canBeCopied(was.part));
    if (leaving.length <= MOST_FOLDS) leaving.forEach(leave);
  });

  observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ["hidden"], attributeOldValue: true });
  const quietly = { capture: true, passive: true };
  const presses = ["pointerdown", "click", "contextmenu", "submit"];
  presses.forEach((type) => window.addEventListener(type, onPress, quietly));
  window.addEventListener("keydown", onKey, quietly);
  return () => {
    observer.disconnect();
    presses.forEach((type) => window.removeEventListener(type, onPress, quietly));
    window.removeEventListener("keydown", onKey, quietly);
  };
}
