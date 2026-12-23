/**
 * Visual regression: one screenshot per board route at 1440, 820 and 390 px in both themes, compared with the
 * baselines committed in parity/shots/.
 *
 *   node parity/shots.mjs [--update] [--only Main,Post] [--base URL] [--api URL]
 *
 * A pixel is different when its colour differs by more than `pixelmatch`'s threshold; a screen fails when more
 * than MAX_DIFFERENT_RATIO of its pixels differ. Failing screens write `<name>.diff.png` and `<name>.actual.png`
 * to parity/shots-out/ (uploaded only on failure). An intentional visual change is accepted by running with
 * `--update` and committing the new baselines. A screen with no baseline yet is written, not failed.
 * Only routes that render the same on every run belong here: pages showing live dates, counters or
 * random content are masked or left to the style-level parity check.
 */
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SCREENS, THEMES } from "./screens.mjs";
import { plainSite } from "./plainSite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const baselineDir = join(here, "shots");
const outDir = join(here, "shots-out");
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const update = args.includes("--update");
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const api = option("api", process.env.PARITY_API ?? "http://127.0.0.1:3001");
const only = option("only", "").split(",").filter(Boolean);

const VIEWPORTS = [
  { name: "1440", width: 1440, height: 900 },
  { name: "820", width: 820, height: 1100 },
  { name: "390", width: 390, height: 844 },
];
const MAX_DIFFERENT_RATIO = 0.002;
/** Pages whose content is the same on every run once the seed is in. */
const STATIC_BOARDS = ["Main", "Writing", "Post", "Series", "Topic", "Status"];

const posts = await (await fetch(`${api}/api/posts`)).json();
const routeData = { slug: posts[0]?.slug };

mkdirSync(baselineDir, { recursive: true });
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const failures = [];
let written = 0;

for (const screen of SCREENS) {
  if (!STATIC_BOARDS.includes(screen.board) || (only.length > 0 && !only.includes(screen.board))) continue;
  const route = typeof screen.route === "function" ? screen.route(routeData) : screen.route;
  for (const theme of THEMES) {
    for (const viewport of VIEWPORTS) {
      const name = `${screen.board}-${theme}-${viewport.name}`;
      const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
      await plainSite(context);
      await context.addInitScript((mode) => localStorage.setItem("folio-mode", mode), theme);
      const page = await context.newPage();
      await page.goto(base + route, { waitUntil: "networkidle" });
      const actual = await page.screenshot({ animations: "disabled" });
      await context.close();

      const baselinePath = join(baselineDir, `${name}.png`);
      if (update || !existsSync(baselinePath)) {
        writeFileSync(baselinePath, actual);
        written++;
        continue;
      }
      const expected = PNG.sync.read(readFileSync(baselinePath));
      const received = PNG.sync.read(actual);
      if (expected.width !== received.width || expected.height !== received.height) {
        failures.push(`${name}: size changed from ${expected.width}x${expected.height} to ${received.width}x${received.height}`);
        writeFileSync(join(outDir, `${name}.actual.png`), actual);
        continue;
      }
      const diff = new PNG({ width: expected.width, height: expected.height });
      const different = pixelmatch(expected.data, received.data, diff.data, expected.width, expected.height, { threshold: 0.1 });
      const ratio = different / (expected.width * expected.height);
      if (ratio > MAX_DIFFERENT_RATIO) {
        failures.push(`${name}: ${(ratio * 100).toFixed(2)}% of pixels differ`);
        writeFileSync(join(outDir, `${name}.diff.png`), PNG.sync.write(diff));
        writeFileSync(join(outDir, `${name}.actual.png`), actual);
      }
    }
  }
}
await browser.close();

if (written > 0) console.log(`wrote ${written} baseline screenshot(s) in parity/shots/; commit them`);
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("screenshots match their baselines");
