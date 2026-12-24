import { onReadingRest } from "./readingRest";

/**
 * What moves on a page with nobody touching it: live dots, lit words, cover drawings, the footer's coloured line. One of these that the
 * page itself has to draw makes the browser go through the whole page for every frame of the screen, 60 to 144 times a second, also when
 * it is scrolled away: the graphics card only takes over what is near the screen. On a phone that alone keeps a processor half busy.
 *
 * So a loop rests while it is off screen (M172), what only decorates an article rests while a phone is held still over it
 * (`lib/readingRest.ts`), and the one kind that is always the page's own work goes in fewer steps.
 */

/** Loops that tell one story together rest together, or they would come back out of step. */
const TOGETHER = ".cva, .fmed, .k-mark, .k-line, svg";
/** The loops that are never what somebody reads. */
const DECORATION = ".cva, .k-line";

/** A gradient cut to the shape of letters (`.rgb`): the graphics card cannot run it, each step is worked out and painted with the page. */
const WAVE = "rgb-wave";
/** Each step moves a headline's colours about fifteen pixels along a gradient a thousand wide, which is not seen as a step. By the clock,
 *  so the colours keep one pace on every screen. */
const WAVE_STEP_MS = 1000 / 16;

type Group = { waves: Set<Animation>; seen: boolean };

export type Loops = {
  /** Takes in the loops that are there now: those of a page that was drawn out of sight do not say when they start. */
  look: () => void;
  stop: () => void;
};

const isLoop = (animation: Animation): animation is CSSAnimation =>
  animation instanceof CSSAnimation && animation.effect?.getComputedTiming().iterations === Infinity;

export function runLoops(): Loops {
  const groups = new Map<Element, Group>();
  const waving = new Set<Group>();
  let timer = 0;

  const step = () => {
    timer = 0;
    if (document.hidden || waving.size === 0) return;
    const now = performance.now();
    for (const group of waving) for (const wave of group.waves) wave.currentTime = now;
    timer = window.setTimeout(step, WAVE_STEP_MS);
  };
  const go = () => {
    if (!timer) step();
  };

  let reading = false;
  const settle = (root: Element, { seen }: Group) => root.toggleAttribute("data-loop-paused", !seen || (reading && root.closest(DECORATION) !== null));
  const offRest = onReadingRest((resting) => {
    reading = resting;
    groups.forEach((group, root) => settle(root, group));
  });

  const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      const group = groups.get(target);
      if (!group) continue;
      group.seen = isIntersecting;
      settle(target, group);
      if (isIntersecting && group.waves.size > 0) waving.add(group);
      else waving.delete(group);
      if (target.isConnected) continue;
      groups.delete(target);
      watcher.unobserve(target);
    }
    go();
  });

  const take = (animation: Animation) => {
    const element = animation.effect instanceof KeyframeEffect ? animation.effect.target : null;
    if (!element || !isLoop(animation)) return;
    const root = element.closest(TOGETHER) ?? element;
    let group = groups.get(root);
    if (!group) {
      groups.set(root, (group = { waves: new Set(), seen: false }));
      watcher.observe(root);
    }
    if (animation.animationName !== WAVE) return;
    animation.pause();
    for (const old of group.waves) if (old.playState === "idle") group.waves.delete(old);
    group.waves.add(animation);
    if (!group.seen) return;
    waving.add(group);
    go();
  };

  let looking = 0;
  const look = () => {
    looking = 0;
    document.getAnimations().forEach(take);
  };
  // A page of covers starts hundreds of loops in one frame, and asking for the loops of one element goes through those of the whole page.
  // The events of a frame come before its callbacks, so this still catches them in the frame they start in.
  const onStart = () => {
    looking ||= requestAnimationFrame(look);
  };
  look();
  document.addEventListener("animationstart", onStart);
  document.addEventListener("visibilitychange", go);
  return {
    look,
    stop() {
      window.clearTimeout(timer);
      cancelAnimationFrame(looking);
      watcher.disconnect();
      offRest();
      for (const [root, { waves }] of groups) {
        root.removeAttribute("data-loop-paused");
        for (const wave of waves) wave.play();
      }
      document.removeEventListener("animationstart", onStart);
      document.removeEventListener("visibilitychange", go);
    },
  };
}
