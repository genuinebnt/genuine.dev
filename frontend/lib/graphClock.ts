/**
 * Frame-rate independent timing for the graph canvas. A display may call the animation
 * loop at 60, 120 or 144 Hz; physics advances in fixed steps and easing is derived from
 * elapsed milliseconds, so the layout settles to the same picture in the same wall time
 * on every display.
 */

/** The physics runs at the rate it was tuned at: one step per 60 Hz frame. */
export const PHYSICS_STEP_MS = 1000 / 60;
/** After a stalled tab, catch up by at most this many steps instead of spiralling. */
const MAX_STEPS_PER_FRAME = 4;
/** A frame longer than this (a backgrounded tab) counts as this long. */
const MAX_FRAME_MS = 100;

export type Clock = { last: number | null; carryMs: number };

export const newClock = (): Clock => ({ last: null, carryMs: 0 });

/** How many fixed physics steps are due at `now`; keeps the remainder for the next frame. */
export function stepsDue(clock: Clock, now: number): number {
  const elapsed = clock.last === null ? PHYSICS_STEP_MS : Math.min(now - clock.last, MAX_FRAME_MS);
  clock.last = now;
  clock.carryMs += elapsed;
  const steps = Math.min(Math.floor(clock.carryMs / PHYSICS_STEP_MS), MAX_STEPS_PER_FRAME);
  clock.carryMs = steps === MAX_STEPS_PER_FRAME ? 0 : clock.carryMs - steps * PHYSICS_STEP_MS;
  return steps;
}

/** Forget the previous frame, so the first frame after idling is not counted as a long one. */
export function resetClock(clock: Clock): void {
  clock.last = null;
  clock.carryMs = 0;
}

/** Exponential approach: covers the same share of the distance in the same time at any frame rate. */
export function easeToward(current: number, goal: number, elapsedMs: number, timeConstantMs: number): number {
  return goal + (current - goal) * Math.exp(-elapsedMs / timeConstantMs);
}

/** Time constants matching the old per-frame factors (0.18 and 0.25 at 60 Hz). */
export const CAMERA_EASE_MS = 84;
export const HOVER_EASE_MS = 58;

/**
 * How far the picture is between the last two physics steps, 0 to 1. Drawing the blend of
 * the previous and current step by this much keeps motion smooth on displays that refresh
 * faster than the physics steps (at 120 Hz every other frame would otherwise repeat).
 */
export function renderFraction(clock: Clock): number {
  return Math.min(1, Math.max(0, clock.carryMs / PHYSICS_STEP_MS));
}

export const blend = (previous: number, current: number, fraction: number): number => previous + (current - previous) * fraction;
