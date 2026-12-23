import { showToast } from "./toast";

/** How long a copy button shows its drawn check before it changes back (M71). */
export const COPIED_MS = 1200;

/** The check a copy button turns into: it draws itself (`.k-chk` in _motion.scss), and sits still under Reduce motion. */
export const CHECK_SVG =
  '<svg class="k-chk" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>';

/** Shows `copiedHtml` in `button` for `COPIED_MS`, then puts back what it held. */
export function flashCopied(button: HTMLElement, copiedHtml: string): void {
  const original = button.innerHTML;
  button.innerHTML = copiedHtml;
  window.setTimeout(() => {
    button.innerHTML = original;
  }, COPIED_MS);
}

/** Puts `text` on the clipboard. False when the browser refuses or has none (a page without https), so the caller can say so. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Copies `text` and says how it went in a toast; `done` is what it says when it worked. */
export async function copyWithToast(text: string, done = "Copied", detail?: string): Promise<boolean> {
  const copied = await copyText(text);
  showToast(copied ? { text: done, detail } : { tone: "error", text: "Couldn't copy", detail: "The browser refused. Select the text and copy it by hand." });
  return copied;
}
