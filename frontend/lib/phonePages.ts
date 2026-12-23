import type { PhoneTab } from "./navigation";

/**
 * What the header's tabs and the pages under them tell each other on a phone, where an area's tabs are pages one swipe apart
 * (`components/phone/PhonePages.tsx`). The page says which tabs it has and which one it stands on; the header draws them and asks
 * for another. An area whose page holds no such pages (the glossary) says nothing, and its tabs are plain links.
 */
export type PhonePages = { tabs: readonly PhoneTab[]; at: number; go: (index: number) => void };

let shown: PhonePages | null = null;
const listeners = new Set<() => void>();
const followers = new Set<(place: number, held: boolean) => void>();

export const readPhonePages = () => shown;

/** Shows `pages` in the header until the returned function takes them away. */
export function showPhonePages(pages: PhonePages): () => void {
  shown = pages;
  for (const listener of listeners) listener();
  return () => {
    if (shown !== pages) return;
    shown = null;
    for (const listener of listeners) listener();
  };
}

export function onPhonePages(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Where the pages stand, in pages: 1.5 is halfway between the second and the third. `held` while a finger has them. */
export function movePhonePages(place: number, held: boolean) {
  for (const follow of followers) follow(place, held);
}

export function followPhonePages(follow: (place: number, held: boolean) => void): () => void {
  followers.add(follow);
  return () => followers.delete(follow);
}

/** The pill's left edge and width at `place`, between the two tabs it is passing. */
export function pillAt(tabs: readonly { left: number; width: number }[], place: number): { left: number; width: number } | null {
  if (tabs.length === 0) return null;
  const held = Math.min(Math.max(place, 0), tabs.length - 1);
  const from = tabs[Math.floor(held)];
  const to = tabs[Math.ceil(held)];
  const share = held - Math.floor(held);
  return { left: from.left + (to.left - from.left) * share, width: from.width + (to.width - from.width) * share };
}
