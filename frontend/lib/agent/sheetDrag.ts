/** How far the sheet must be pulled down to close it, and how fast a flick closes it from less. */
export const CLOSE_DISTANCE_PX = 110;
export const CLOSE_VELOCITY_PX_PER_MS = 0.6;

/** Whether letting go after pulling the sheet down `distance` px in `elapsedMs` closes it. Pulling up never does. */
export function shouldClose(distance: number, elapsedMs: number): boolean {
  if (distance <= 0) return false;
  return distance >= CLOSE_DISTANCE_PX || (distance > 24 && distance / Math.max(1, elapsedMs) >= CLOSE_VELOCITY_PX_PER_MS);
}
