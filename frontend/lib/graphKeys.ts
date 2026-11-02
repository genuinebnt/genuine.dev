export type Direction = "left" | "right" | "up" | "down";

type Point = { slug: string; x: number; y: number };

const VECTOR: Record<Direction, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/** Arrow keys the canvas listens for, as directions. */
export const ARROW_DIRECTION: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

/**
 * The page to move to when an arrow key is pressed on the graph: the nearest one lying within
 * 45° of that direction, so "right" never jumps to something that is mostly above or below.
 * Null when nothing lies that way, so the key does nothing rather than wrapping around.
 */
export function nextInDirection(from: Point, others: Point[], direction: Direction): string | null {
  const [dx, dy] = VECTOR[direction];
  let best: { slug: string; distance: number } | null = null;
  for (const other of others) {
    if (other.slug === from.slug) continue;
    const along = (other.x - from.x) * dx + (other.y - from.y) * dy;
    const across = Math.abs((other.x - from.x) * dy - (other.y - from.y) * dx);
    if (along <= 0 || across > along) continue;
    const distance = Math.hypot(other.x - from.x, other.y - from.y);
    if (!best || distance < best.distance) best = { slug: other.slug, distance };
  }
  return best?.slug ?? null;
}
