import { today } from "../festivals";

const KEPT_KEY = "backupPageKept";

/**
 * Has the service worker keep the page for when the whole server is gone, in the theme that is on now (`public/sw.js`). Once a day, and
 * again when the theme changes: that is a page and one theme's drawing.
 */
export async function keepBackupPage() {
  const theme = document.documentElement.dataset.festival ?? null;
  const kept = `${today()} ${theme ?? "plain"}`;
  try {
    if (localStorage.getItem(KEPT_KEY) === kept) return;
    const { active } = await navigator.serviceWorker.ready;
    active?.postMessage({ type: "keep-backup-page", theme });
    localStorage.setItem(KEPT_KEY, kept);
  } catch {
    // Storage refused: then the worker has nowhere to keep a page either.
  }
}
