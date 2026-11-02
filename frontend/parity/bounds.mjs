/**
 * Content-bounds check: does each app screen occupy the same horizontal band as its board?
 *
 *   node parity/bounds.mjs [--only Main,Errors] [--base URL]
 *
 * For every screen in screens.mjs that needs no sign-in or overlay, at 1280, 1440 and 1800 px wide it measures the
 * band between the leftmost and rightmost edge of the page's content (below the header, above the footer) on
 * the board and in the app and prints both. Only the Errors screen is gated (fails when the left inset or the width
 * differ by more than the tolerance); the other boards' structures differ too much for one selector, so they are
 * for review.
 * The Errors board draws all its states in a two-column grid, so there the app is compared with the
 * viewport minus the page gutters: one state fills the window.
 */
import { chromium } from "playwright";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SCREENS } from "./screens.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const boardsDir = resolve(here, "../../docs/redesign");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const only = option("only", "")?.split(",").filter(Boolean);
const WIDTHS = [1280, 1440, 1800];
const TOLERANCE_PX = 2;
const PAGE_GUTTER_PX = 20;

/** Left and right edges of everything visible inside `root`, ignoring full-bleed backgrounds. */
function contentBand([rootSelector, skipSelectors]) {
  const root = document.querySelector(rootSelector);
  if (!root) return null;
  let left = Infinity;
  let right = -Infinity;
  const skipped = skipSelectors.flatMap((selector) => [...document.querySelectorAll(selector)]);
  for (const element of root.querySelectorAll("*")) {
    if (skipped.some((skip) => skip.contains(element))) continue;
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    // Off-screen parts (skip links, carousels, decorative bleed) are not content bounds.
    if (box.left < 0 || box.right > innerWidth + 1) continue;
    if (box.width < 4 || box.height < 4 || style.visibility === "hidden" || style.position === "fixed") continue;
    // A page-wide wrapper only sets the frame; its children are the content.
    if (box.width >= innerWidth - 1 && element.children.length > 0) continue;
    left = Math.min(left, box.left);
    right = Math.max(right, box.right);
  }
  return left === Infinity ? null : { left: Math.round(left), width: Math.round(right - left) };
}

const checkable = SCREENS.filter((screen) => !screen.auth && !screen.press && !screen.viewport && typeof screen.route === "string");
const wanted = checkable.filter((screen) => !only?.length || only.includes(screen.board));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
let failures = 0;
for (const screen of wanted) {
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(base + screen.route, { waitUntil: "networkidle" });
    const app = await page.evaluate(contentBand, ["main", ["footer"]]);
    await page.goto(pathToFileURL(`${boardsDir}/${screen.board}.dc.html`).href, { waitUntil: "networkidle" });
    const board = screen.board === "Errors"
      ? { left: PAGE_GUTTER_PX, width: width - 2 * PAGE_GUTTER_PX }
      : await page.evaluate(contentBand, [".fx", [".hdr", "header", "footer"]]);
    await page.close();
    const ok = app && board && Math.abs(app.left - board.left) <= TOLERANCE_PX && Math.abs(app.width - board.width) <= TOLERANCE_PX;
    // Boards differ in structure, so only the Errors comparison is exact; the rest report numbers for review.
    const gated = screen.board === "Errors";
    if (gated && !ok) failures += 1;
    console.log(`${ok ? "ok  " : gated ? "FAIL" : "info"} ${screen.board.padEnd(10)} ${width}  board ${JSON.stringify(board)}  app ${JSON.stringify(app)}`);
  }
}
await browser.close();
process.exit(failures ? 1 : 0);
