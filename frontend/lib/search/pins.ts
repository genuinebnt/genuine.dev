/**
 * The places the owner pinned in the ⌘K palette: documents (`doc:<slug>`) and commands (`cmd:<id>`), newest pin first. They head the
 * list before anything is typed. Kept only in this browser, like the palette's recent uses.
 */

const KEY = "genuine:palette-pins";
const MAX_PINS = 24;

export function readPins(): string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** `pins` with `id` added at the front, or taken out when it is already pinned. */
export function withPinToggled(pins: string[], id: string): string[] {
  return pins.includes(id) ? pins.filter((pin) => pin !== id) : [id, ...pins].slice(0, MAX_PINS);
}

export function writePins(pins: string[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(pins));
  } catch {
    // Storage blocked (private mode): pins last until the page is closed.
  }
}
