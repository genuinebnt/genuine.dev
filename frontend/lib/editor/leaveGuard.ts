/** Which link clicks take the owner away from the open document (the browser's own warning does not cover moves inside the app). */

export type LinkClick = { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean };

export type ClickedLink = { href: string | null; target: string | null; download: boolean };

/**
 * The address the click would move the app to, or null when the page stays where it is: a new tab or window, a download,
 * another site (a full page load, which the browser warns about itself) or a place on this same page.
 */
export function leavingTo(click: LinkClick, link: ClickedLink, here: URL): string | null {
  if (click.defaultPrevented || click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (!link.href || link.download || (link.target && link.target !== "_self")) return null;
  const to = new URL(link.href, here);
  if (to.origin !== here.origin || to.pathname === here.pathname) return null;
  return `${to.pathname}${to.search}${to.hash}`;
}
