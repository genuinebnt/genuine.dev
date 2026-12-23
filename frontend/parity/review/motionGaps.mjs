/**
 * Finds what comes or goes in one step. `watchMotion` runs in the page: from `begin` to `gaps` it keeps every element an
 * animation or transition ran on, then compares what was on screen before and after and names the outermost parts that
 * changed while neither they, nor what holds them, nor anything in them moved.
 */

/** What stays still on purpose, as `lib/pressMotion.ts` has it: small parts swap, and a tall one that goes would drag the page along. */
const LIMITS = { smallest: 5200, tallestFold: 640, mostFolds: 12 };
/** Texts being written, parts that see to their own motion, the pictures of a step-by-step figure, which would blink as it plays, and toasts, which come and go by the clock. */
const STILL = ".ProseMirror *, [data-own-motion], [data-own-motion] *, .pl-stage *, .cp-code *, .k-toasts *";

function watchMotion({ smallest, tallestFold, mostFolds, still }) {
  /** Still clear on the first frame of its entrance counts as shown: it is on its way since an earlier press. */
  const shown = (element, arriving) => element.checkVisibility({ checkOpacity: !arriving, checkVisibilityCSS: true });
  const boxOf = (element) => {
    const { width, height, top, left } = element.getBoundingClientRect();
    return { width, height, top, left };
  };
  const seen = ({ width, height, top, left }) => Math.min(width, innerWidth) * Math.min(height, innerHeight) >= smallest && top < innerHeight && top + height > 0 && left < innerWidth && left + width > 0;
  /** Where an element sits, by its classes: a part reads the same on every page that has it. */
  const place = (element) => {
    const path = [];
    for (let node = element; node && node !== document.body && path.length < 3; node = node.parentElement) {
      path.unshift(node.tagName.toLowerCase() + [...node.classList].slice(0, 3).map((name) => `.${name}`).join(""));
    }
    return path.join(" > ");
  };
  const wordsOf = (element) => element.textContent.trim().replace(/\s+/g, " ");
  /** Everything on screen, with what is needed to name an element after React has taken it out. */
  const snapshot = () => {
    const parts = new Map();
    const arriving = new Set(document.getAnimations().map(({ effect }) => effect.target));
    for (const element of document.body.querySelectorAll("*")) {
      if (arriving.has(element.parentElement)) arriving.add(element);
      if (element.closest(`svg *, .k-leaving, .k-tip, .fx-rip, ${still}`) || !shown(element, arriving.has(element))) continue;
      const box = boxOf(element);
      parts.set(element, { box, parent: element.parentElement, place: seen(box) ? place(element) : "", text: seen(box) ? wordsOf(element).slice(0, 60) : "", holds: seen(box) ? [...element.children].map(wordsOf).filter(Boolean) : [] });
    }
    return parts;
  };
  /** How much of `a` lies under `b`, from 0 to 1. */
  const covered = (a, b) => {
    const width = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left);
    const height = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top);
    return width > 0 && height > 0 ? (width * height) / (a.width * a.height) : 0;
  };

  let before = new Map();
  let moved = new Set();
  let wholePage = false;
  /** What was put in or taken out. Anything else that comes or goes does so by its styles, which `lib/pressMotion.ts` cannot see. */
  let drawn = new Set();
  new MutationObserver((records) => {
    for (const { addedNodes, removedNodes } of records) for (const node of [...addedNodes, ...removedNodes]) drawn.add(node);
  }).observe(document, { childList: true, subtree: true });
  // Told by the browser when something starts to move, and not looked up on every frame: a busy machine skips frames.
  const COLOURS = /color|background|shadow|fill|stroke|outline|filter/;
  addEventListener("transitionrun", ({ target, propertyName }) => COLOURS.test(propertyName) || moved.add(target), true);
  const loops = (animation) => animation.effect.getComputedTiming().iterations === Infinity;
  addEventListener("animationstart", ({ target, animationName }) => {
    if (!target.getAnimations({ subtree: true }).some((animation) => animation.animationName === animationName && loops(animation))) moved.add(target);
  }, true);
  const { animate } = Element.prototype;
  Element.prototype.animate = function (...how) {
    moved.add(this);
    return animate.apply(this, how);
  };
  const { startViewTransition } = Document.prototype;
  Document.prototype.startViewTransition = function (...how) {
    wholePage = true;
    return startViewTransition.apply(this, how);
  };

  window.motionWatch = {
    begin() {
      before = snapshot();
      moved = new Set();
      drawn = new Set();
      wholePage = false;
    },
    gaps() {
      // A change of page, or a list that rearranges itself, moves as a whole; a page loaded anew has nothing before it.
      if (wholePage || before.size === 0) return [];
      const after = snapshot();
      // Begun, but the graphics card has not taken it over yet, so no event has said so.
      for (const animation of document.getAnimations()) if (animation.pending && !loops(animation) && !COLOURS.test(animation.transitionProperty ?? "")) moved.add(animation.effect.target);
      // A fold opens over time without telling anyone: its content is a part of the browser's own that fires no events.
      const folds = (node) => node.localName === "details" && parseFloat(getComputedStyle(node, "::details-content").transitionDuration) > 0;
      // Shown and hidden over time by its own rule: it may have started on the way to the press, when the page scrolled.
      const turns = (node) => getComputedStyle(node).transitionProperty.includes("visibility");
      const heldBy = (element) => {
        for (let node = element; node; node = node.parentElement) if (moved.has(node) || folds(node) || turns(node)) return true;
        return false;
      };
      const playsInside = (element) => [...moved].some((node) => element.contains(node));
      const leaving = [...moved].filter((node) => node.classList.contains("k-leaving")).map((node) => node.className.replace(/ k-(leaving|folding)/g, ""));
      const came = [...after].filter(([element]) => !before.has(element));
      const went = [...before].filter(([element]) => !after.has(element));
      const outermost = (part, others) => !part.parent || part.parent === document.body || !others.has(part.parent);
      const newParts = new Set(came.map(([element]) => element));
      const arrived = came.filter(([, part]) => part.place && outermost(part, newParts)).map(([, part]) => part);
      const goneParts = new Set(went.map(([element]) => element));
      const isDrawn = (element) => {
        for (let node = element; node; node = node.parentElement) if (drawn.has(node)) return true;
        return false;
      };
      const report = (kind, part, element) => ({ kind, place: part.place, text: `${isDrawn(element) ? "" : "(by its styles) "}${part.text}`, box: { ...part.box, x: part.box.left + scrollX, y: part.box.top + scrollY } });
      const appears = came
        .filter(([element, part]) => part.place && outermost(part, newParts) && !heldBy(element) && !playsInside(element))
        // The same part drawn again by React, here or further along, or with something small in it changed: it was there before.
        .filter(([, part]) => !went.some(([, was]) => was.place === part.place && (was.text === part.text || was.holds.some((words) => part.holds.includes(words)))))
        .map(([element, part]) => report("appears", part, element));
      const goes = went
        .filter(([element, part]) => part.place && part.box.height <= tallestFold && outermost(part, goneParts) && !heldBy(element) && !heldBy(part.parent) && !leaving.includes(element.className))
        // Something else stands in its place now: that arrival is judged instead.
        .filter(([, part]) => !arrived.some((now) => now.parent === part.parent) && arrived.reduce((sum, now) => sum + covered(part.box, now.box), 0) < 0.5)
        .map(([element, part]) => report("goes", part, element));
      const together = went.filter(([, part]) => outermost(part, goneParts)).length;
      return together > mostFolds ? appears : [...appears, ...goes];
    },
  };
}

export const armMotion = (context) => context.addInitScript(watchMotion, { ...LIMITS, still: STILL });
export const beginMotion = (page) => page.evaluate(() => window.motionWatch.begin());
/** The browser says that something moves on the frame it starts, which on a busy machine is later than the page is quiet. */
export const motionGaps = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(window.motionWatch.gaps())))));
