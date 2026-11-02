/** Time constant of the easing, in ms: the bar closes ~63% of the remaining gap every 90 ms, at any refresh rate. */
const EASE_TIME_CONSTANT_MS = 90;
const SETTLED_BELOW = 0.0005;

export interface Smoother {
  /** Moves toward `target` (0–1) over the next frames. */
  set(target: number): void;
  /** Shows `value` (0–1) immediately and stops easing. */
  jump(value: number): void;
  stop(): void;
}

/**
 * Eases a 0–1 value toward its target on animation frames, scaled by the real elapsed time
 * so the motion is identical at 60, 120 and 144 Hz, and reports each step to `apply`.
 * It runs outside React: the caller writes a transform, so no layout and no renders.
 */
export function createSmoother(apply: (value: number) => void, initial = 0): Smoother {
  let shown = initial;
  let target = initial;
  let frame = 0;
  let last = 0;
  const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const step = (now: number) => {
    const elapsed = last ? Math.min(now - last, 100) : 16;
    last = now;
    shown += (target - shown) * (1 - Math.exp(-elapsed / EASE_TIME_CONSTANT_MS));
    if (Math.abs(target - shown) < SETTLED_BELOW) {
      shown = target;
      frame = 0;
    } else {
      frame = requestAnimationFrame(step);
    }
    apply(shown);
  };

  return {
    set(next) {
      target = next;
      if (reducedMotion()) return this.jump(next);
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(step);
      }
    },
    jump(value) {
      cancelAnimationFrame(frame);
      frame = 0;
      shown = target = value;
      apply(value);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}
