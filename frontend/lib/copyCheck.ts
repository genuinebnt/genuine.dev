import { motionIsReduced } from "./motion";
import { showToast } from "./toast";

/** How long a copy button shows its drawn check before it changes back (M71). */
export const COPIED_MS = 1200;

/** The check a copy button turns into: it draws itself (`.k-chk` in _motion.scss), and sits still under Reduce motion. */
export const CHECK_SVG =
  '<svg class="k-chk" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5"/></svg>';

/** What each button that is saying "Copied" held before, and when it changes back. */
const flashing = new WeakMap<HTMLElement, { original: string; timer: number }>();

/** Shows `copiedHtml` in `button` for `COPIED_MS`, then puts back what it held. A second press starts that time again. */
export function flashCopied(button: HTMLElement, copiedHtml: string): void {
  const before = flashing.get(button);
  window.clearTimeout(before?.timer);
  const original = before?.original ?? button.innerHTML;
  button.innerHTML = copiedHtml;
  const timer = window.setTimeout(() => {
    button.innerHTML = original;
    flashing.delete(button);
  }, COPIED_MS);
  flashing.set(button, { original, timer });
}

/** Sends a soft light down the lines of `code` that are on the screen, so it is clear what was copied. */
export function lightCopied(code: Element): void {
  if (motionIsReduced()) return;
  const lines = [...code.querySelectorAll<HTMLElement>(".ln")].filter((line) => {
    const { top, bottom } = line.getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight;
  });
  lines.forEach((line, at) => {
    line.style.setProperty("--n", String(at));
    line.classList.remove("copied");
  });
  // Pressed again while the light still runs: reading the size lets it start over.
  void code.getBoundingClientRect();
  lines.forEach((line) => {
    line.classList.add("copied");
    line.addEventListener("animationend", () => line.classList.remove("copied"), { once: true });
  });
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
