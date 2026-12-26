/**
 * The layout check: opens every screen in layout-screens.mjs at three widths, runs the detectors, and fails on any
 * layout finding that is not already recorded in known-layout.txt. The list can shrink but never grow by accident.
 *
 *   node parity/review/gate.mjs [--only post-diagrams,editor] [--update] [--base URL] [--api URL] [--jobs 4] [--font serif]
 *
 * Needs the site and API running on seeded content (`just check-ui` starts them). Each new finding gets a crop with
 * the problem boxed in parity/layout-out/.
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { causeSelector } from "./findings.mjs";
import { cropWithBox } from "./crop.mjs";
import { SCREENS, WIDTHS } from "./layout-screens.mjs";
import { inParallel, layoutFindings, login, openPage, option, refusals, settle, visit } from "./site.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const only = option("only", "").split(",").filter(Boolean);
const jobs = Number(option("jobs", "4"));
const update = process.argv.includes("--update");
const knownPath = join(here, "known-layout.txt");
const outDir = join(here, "..", "layout-out");

const screens = SCREENS.filter((screen) => only.length === 0 || only.includes(screen.name));
if (screens.length === 0) throw new Error(`no screen called ${only.join(", ")}`);
const cells = screens.flatMap((screen) => (screen.widths ?? WIDTHS).map((width) => ({ screen, width })));
const owner = screens.some((screen) => screen.auth) ? await login() : null;
const known = new Set(existsSync(knownPath) ? readFileSync(knownPath, "utf8").split("\n").filter((line) => line && !line.startsWith("#")) : []);
const found = new Set();
const fresh = [];
const broken = [];
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

// The assistant's listening state needs a microphone, which no check machine has: Chromium plays a test tone instead.
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});

/** An error with what it waited for and what was in the way: its first line alone says neither. */
const whatStopped = (error) => stripVTControlCharacters(error.message).split("\n").filter((line) => line.trim()).slice(0, 14).join("\n    ");

async function check({ screen, width }) {
  const { context, page, blocked, wrongMode } = await openPage(browser, screen, width, screen.auth ? owner : null);
  const label = `${screen.name} at ${width}px`;
  try {
    await visit(page, screen);
    if (screen.open) {
      await screen.open(page);
      await settle(page);
    }
    if (blocked.size) throw new Error(refusals(blocked));
    if (wrongMode.size) throw new Error(`the page is light and still asked for ${[...wrongMode].join(", ")}: draw both modes and let when-light and when-dark choose (docs/UI-GUIDELINES.md)`);
    const findings = await layoutFindings(page);
    let crops = 0;
    for (const finding of findings) {
      const key = `${screen.name}|${width}|${finding.detector}|${causeSelector(finding.selector)}`;
      if (found.has(key)) continue;
      found.add(key);
      if (known.has(key) || update) continue;
      const crop = join(outDir, `${screen.name}-${width}-${crops++}.png`);
      await cropWithBox(page, finding.box, crop).catch(() => {});
      fresh.push(`${label}: ${finding.detector}: ${finding.selector}\n    ${finding.message}\n    ${crop}`);
    }
  } catch (error) {
    const shot = join(outDir, `${screen.name}-${width}-could-not-check.png`);
    await page.screenshot({ path: shot }).catch(() => {});
    broken.push(`${label}: ${whatStopped(error)}\n    ${shot}`);
  } finally {
    await context.close();
  }
}

await inParallel(cells, jobs, check);
await browser.close();

/** A run judges only the screens and widths it looked at, so `--only` cannot drop the rest of the list. */
const looked = new Set(cells.map(({ screen, width }) => `${screen.name}|${width}`));
const inRun = (key) => looked.has(key.split("|", 2).join("|"));

console.log(`${cells.length} screen(s) checked, ${found.size} layout finding(s)`);
if (broken.length) console.log(`\nCould not check:\n  ${broken.sort().join("\n  ")}`);
if (update) {
  if (broken.length) {
    console.error("\nknown-layout.txt left as it was: every screen has to load before the list is rewritten.");
    process.exit(1);
  }
  const lines = [...[...known].filter((key) => !inRun(key)), ...found].sort();
  writeFileSync(knownPath, `# Layout findings that predate the check (docs/UI-GUIDELINES.md). Delete a line when you fix it; never add one by hand.\n${lines.join("\n")}\n`);
  console.log(`known-layout.txt rewritten: ${lines.length} finding(s)`);
  process.exit(0);
}
const fixed = [...known].filter((key) => inRun(key) && !found.has(key));
if (fixed.length) console.log(`\n${fixed.length} known finding(s) no longer show; run with --update to drop them from the list.`);
if (fresh.length) console.error(`\n${fresh.length} new layout problem(s):\n  ${fresh.sort().join("\n  ")}`);
else if (!broken.length) console.log("No layout problems beyond the known ones.");
process.exit(fresh.length || broken.length ? 1 : 0);
