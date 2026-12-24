import { drawIcon, type Icon } from "./icon";

/** Sharp on any screen, and what a phone shows of an open tab. */
const SIZE = 64;
/** The site's own icons, by the element that names each. */
const own = new Map<HTMLLinkElement, string>();
const TAB_ICONS = 'link[rel~="icon"]';

/**
 * Puts a theme's icon on the browser's tab, or with `null` the site's own back. Only the tab of whoever is looking changes: search
 * engines, feeds and bookmarks read the page as the server sent it.
 */
export function wearTabIcon(icon: Icon | null) {
  if (!icon) {
    for (const [link, href] of own) link.href = href;
    own.clear();
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  drawIcon(canvas.getContext("2d")!, icon, SIZE);
  const worn = canvas.toDataURL("image/png");
  for (const link of document.head.querySelectorAll<HTMLLinkElement>(TAB_ICONS)) {
    if (!own.has(link)) own.set(link, link.href);
    if (link.href !== worn) link.href = worn;
  }
}
