import { createListeners } from "./listeners";

/**
 * What the page-change motion needs to know about a navigation: which routes have a headline a card's
 * title can glide into (M68), and the title of the one just clicked, so the loading skeleton can show
 * it at once instead of a grey bar.
 */

/** Pages whose main title carries `vt-headline`. */
const HEADLINE_ROUTES = [/^\/writing\/[^/]+$/, /^\/series\/[^/]+$/, /^\/topics\/[^/]+$/, /^\/wiki\/[^/]+\/[^/]+$/];

export function leadsToHeadline(pathname: string): boolean {
  return HEADLINE_ROUTES.some((route) => route.test(pathname));
}

/** A navigation is slow enough to say so only after this long; quicker ones change the page with nothing extra (M163). */
export const LOADING_LINE_DELAY_MS = 300;

export type ClickedLink = { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };

/** Whether a click on a link will change the page here, so it is worth preparing motion for. */
export function navigatesInPlace(
  click: ClickedLink,
  link: { href: string; target: string; download: boolean },
  here: { origin: string; pathname: string },
): boolean {
  if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  if (link.download || (link.target && link.target !== "_self")) return false;
  const to = new URL(link.href, here.origin);
  return to.origin === here.origin && to.pathname !== here.pathname;
}

/** Addresses beside the pages: answers of the API, files, and pictures made for other sites. */
const NOT_A_PAGE = /^\/(api|uploads|social|healthz)(\/|$)|\.[a-z0-9]+$/i;

export const leadsToPage = (pathname: string) => !NOT_A_PAGE.test(pathname);

let slowAt: Promise<void> | null = null;
const leaving = new Set<(path: string) => void>();

/** Called when a change of page starts, by a link or by code: until it has been slow, the skeleton is kept back. */
export function startWaiting(path: string) {
  slowAt = new Promise((resolve) => setTimeout(resolve, LOADING_LINE_DELAY_MS));
  leaving.forEach((tell) => tell(path));
}

/** Tells `listener` where to as each change of page starts. Returns how to stop. */
export function onLeaving(listener: (path: string) => void): () => void {
  leaving.add(listener);
  return () => leaving.delete(listener);
}

export const untilSlow = () => slowAt;

/** `series` is the name of the series a post is a part of, when the pressed link says so (`data-vt-series`): it stands above the headline. */
export type PendingHeadline = { path: string; title: string; series: string | null };

let pending: PendingHeadline | null = null;
const listeners = createListeners();

export function setPendingHeadline(next: PendingHeadline | null) {
  pending = next;
  listeners.tell();
}

export function getPendingHeadline(): PendingHeadline | null {
  return pending;
}

export const subscribePendingHeadline = listeners.subscribe;
