// The arithmetic of a stepped slider, kept apart from the component so it can be tested without a DOM.

/** Rounds `value` to the nearest step from `min` and keeps it in range. */
export function snapToStep(value: number, min: number, max: number, step: number): number {
  const snapped = min + Math.round((value - min) / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

/** The value under a pointer at `clientX` on a track spanning `left` to `left + width`. */
export function valueAtPointer(clientX: number, left: number, width: number, min: number, max: number, step: number): number {
  if (width <= 0) return min;
  const fraction = Math.min(1, Math.max(0, (clientX - left) / width));
  return snapToStep(min + fraction * (max - min), min, max, step);
}

/** Where the thumb sits, as a percentage of the track. */
export function percentOf(value: number, min: number, max: number): number {
  return max === min ? 0 : ((value - min) / (max - min)) * 100;
}

/** The value a key moves to, or null for a key a slider does not use. */
export function valueForKey(key: string, value: number, min: number, max: number, step: number): number | null {
  const page = Math.max(step, Math.round((max - min) / 10 / step) * step);
  switch (key) {
    case "ArrowLeft":
    case "ArrowDown":
      return snapToStep(value - step, min, max, step);
    case "ArrowRight":
    case "ArrowUp":
      return snapToStep(value + step, min, max, step);
    case "PageDown":
      return snapToStep(value - page, min, max, step);
    case "PageUp":
      return snapToStep(value + page, min, max, step);
    case "Home":
      return min;
    case "End":
      return max;
    default:
      return null;
  }
}
