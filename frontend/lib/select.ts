/** Pure logic behind the shared Select: filtering, keyboard stepping, type-ahead and menu placement. */

export interface SelectOption {
  value: string;
  label: string;
  /** Muted text after the label; also searched. */
  detail?: string;
}

/** Past this many options the menu gets a filter field. */
export const SEARCHABLE_FROM = 8;

export function filterOptions(options: SelectOption[], query: string): SelectOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return options;
  return options.filter((option) => `${option.label} ${option.detail ?? ""}`.toLowerCase().includes(needle));
}

/** Moves the highlight by `delta`, stopping at the ends (a list menu does not wrap). */
export function stepIndex(current: number, delta: number, length: number): number {
  if (length === 0) return -1;
  return Math.min(length - 1, Math.max(0, current + delta));
}

/**
 * Index of the option a typed `buffer` jumps to. A single character cycles forward through
 * options starting with it; a longer buffer keeps the current option if it still matches.
 */
export function typeaheadIndex(options: SelectOption[], buffer: string, current: number): number {
  const needle = buffer.toLowerCase();
  if (!needle || options.length === 0) return -1;
  const cycling = [...needle].every((char) => char === needle[0]);
  const start = cycling ? current + 1 : Math.max(current, 0);
  const probe = cycling ? needle[0] : needle;
  for (let step = 0; step < options.length; step++) {
    const index = (start + step) % options.length;
    if (options[index].label.toLowerCase().startsWith(probe)) return index;
  }
  return -1;
}

export interface MenuPlacement {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  flipped: boolean;
}

interface PlaceInput {
  trigger: { top: number; bottom: number; left: number; width: number };
  viewport: { width: number; height: number };
  /** Height the menu would take at a width, with nothing cutting it off. */
  heightAt: (width: number) => number;
  gap?: number;
  margin?: number;
  minWidth?: number;
  /** The side an open menu is on: it stays there while it fits, or a page scrolling under it would make it jump across its button. */
  flippedNow?: boolean;
}

const MOST_HEIGHT = 320;

/** Opens below the trigger unless that would cut the menu short and there is more room above. */
export function placeMenu({ trigger, viewport, heightAt, gap = 6, margin = 8, minWidth = 0, flippedNow = false }: PlaceInput): MenuPlacement {
  const width = Math.max(trigger.width, minWidth);
  // A longer list scrolls inside this height, so this is all the room it needs.
  const height = Math.min(heightAt(width), MOST_HEIGHT);
  const below = viewport.height - trigger.bottom - gap - margin;
  const above = trigger.top - gap - margin;
  const flipped = (flippedNow && height <= above) || (height > below && above > below);
  const room = flipped ? above : below;
  const maxHeight = Math.max(96, Math.min(height, room));
  const left = Math.min(Math.max(margin, trigger.left), Math.max(margin, viewport.width - width - margin));
  const top = flipped ? trigger.top - gap - maxHeight : trigger.bottom + gap;
  return { top, left, width, maxHeight, flipped };
}

export interface TipPlacement {
  top: number;
  left: number;
  flipped: boolean;
}

/** Centres a tip over its target, above it unless the top edge is too close, and keeps it inside the viewport. */
export function placeTip({
  target,
  tip,
  viewport,
  gap = 8,
  margin = 8,
}: {
  target: { top: number; bottom: number; left: number; width: number };
  tip: { width: number; height: number };
  viewport: { width: number; height: number };
  gap?: number;
  margin?: number;
}): TipPlacement {
  const fitsAbove = target.top - gap - tip.height >= margin;
  const flipped = !fitsAbove && target.bottom + gap + tip.height + margin <= viewport.height;
  const top = fitsAbove || !flipped ? target.top - gap - tip.height : target.bottom + gap;
  const centred = target.left + target.width / 2 - tip.width / 2;
  const left = Math.min(Math.max(margin, centred), Math.max(margin, viewport.width - tip.width - margin));
  return { top: Math.max(margin, top), left, flipped };
}
