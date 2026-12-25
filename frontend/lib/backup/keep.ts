import { loadCostume, today } from "../festivals";
import type { Outfit } from "../outfits";

const KEPT_KEY = "pagesKept";
const BUILD_FILES = "/_next/static/";

/**
 * The build files this page has loaded, the drawings of `theme` among them: those come by name from code that runs, so the offline page's
 * HTML does not say which they are.
 */
async function loadedFiles(theme: Outfit | null) {
  if (theme) await Promise.all([import("../festival/wear"), loadCostume(theme, "other")]);
  const addresses = performance.getEntriesByType("resource").map(({ name }) => name);
  return [...new Set(addresses.filter((address) => address.startsWith(location.origin + BUILD_FILES)))];
}

/**
 * Has the service worker keep the two pages it gives by itself, in the theme that is on now (`public/sw.js`): the one for a reader without a
 * network, and the one for when the whole server is gone. Once a day, and again when the theme changes: that is two pages and one theme's
 * drawings.
 */
export async function keepPages() {
  const theme = (document.documentElement.dataset.festival as Outfit | undefined) ?? null;
  const kept = `${today()} ${theme ?? "plain"}`;
  try {
    if (localStorage.getItem(KEPT_KEY) === kept) return;
    const [{ active }, files] = await Promise.all([navigator.serviceWorker.ready, loadedFiles(theme)]);
    active?.postMessage({ type: "keep-pages", theme, files });
    localStorage.setItem(KEPT_KEY, kept);
  } catch {
    // Storage refused, or the drawings did not come: then there is nothing to keep, or it is asked for again with the next page.
  }
}
