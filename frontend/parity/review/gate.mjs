/**
 * The layout check: opens every screen in layout-screens.mjs at three widths, runs the detectors, and fails on any
 * layout finding that is not already recorded in known-layout.txt. The list can shrink but never grow by accident.
 *
 *   node parity/review/gate.mjs [--only post-diagrams,editor] [--update] [--base URL] [--api URL] [--jobs 4]
 *
 * Needs the site and API running on seeded content (`just check-ui` starts them). Each new finding gets a crop with
 * the problem boxed in parity/layout-out/.
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { enterAs, signIn } from "../owner.mjs";
import { detectInPage, TAP_TARGET_PX, TOUCH_MAX_WIDTH } from "./detectors.mjs";
import { causeSelector } from "./findings.mjs";
import { cropWithBox } from "./crop.mjs";
import { SCREENS, WIDTHS } from "./layout-screens.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const api = option("api", process.env.PARITY_API ?? "http://localhost:3001");
const only = option("only", "").split(",").filter(Boolean);
const jobs = Number(option("jobs", "4"));
const update = args.includes("--update");
const knownPath = join(here, "known-layout.txt");
const outDir = join(here, "..", "layout-out");

/**
 * The detectors exact enough to block on. The others (almost-aligned stacks, loose gaps, tap targets, …) stay in the
 * review report, where a person weighs them.
 */
const GATED = new Set(["horizontal-overflow", "outside-viewport", "clipped-text", "overlap", "spills-box", "cut-off", "wrapped-row", "highlight-mismatch", "crammed", "sticky-collision"]);
/** A layered box over another (a badge, a floating bar) is allowed to overlap, so those stay warnings. */
const blocks = (finding) => GATED.has(finding.detector) && (finding.severity === "error" || finding.detector === "clipped-text");

async function login() {
  const owner = await signIn(api, process.env.PARITY_PASSPHRASE ?? process.env.ADMIN_PASSWORD);
  if (!owner) throw new Error("could not sign in: set PARITY_PASSPHRASE to the admin passphrase (the sandbox's env does)");
  return owner;
}

/** Waits until the page has stopped changing enough to measure: fonts, requests, lazy blocks and entrances. */
async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
  // Data that arrives late redraws the page: wait for half a second with no change and no skeleton, eight at most.
  await page.evaluate(
    () =>
      new Promise((done) => {
        const finish = () => {
          observer.disconnect();
          done();
        };
        const quiet = () => (document.querySelector("main [aria-busy=true], .k-sk-live") ? restart() : finish());
        let timer;
        const restart = () => {
          clearTimeout(timer);
          timer = setTimeout(quiet, 500);
        };
        const observer = new MutationObserver(restart);
        observer.observe(document.body, { subtree: true, childList: true, characterData: true });
        restart();
        setTimeout(finish, 8000);
      }),
  );
  await page.evaluate(() => document.fonts.ready);
}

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

async function check({ screen, width }) {
  const phone = width <= TOUCH_MAX_WIDTH;
  const context = await browser.newContext({ viewport: { width, height: phone ? 844 : 800 }, reducedMotion: "reduce", hasTouch: phone, isMobile: phone });
  if (screen.auth) await enterAs(context, owner, base);
  await context.addInitScript((storage) => {
    localStorage.setItem("folio-mode", "light");
    for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
  }, screen.storage ?? {});
  for (const [path, body] of Object.entries(screen.mock ?? {})) await context.route(`**${path}`, (route) => route.fulfill({ json: body }));
  const blocked = new Set();
  await context.exposeBinding("reportBlocked", (_source, what) => blocked.add(what));
  await context.addInitScript(() => addEventListener("securitypolicyviolation", (event) => window.reportBlocked(`${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile ?? ""}:${event.lineNumber}`)));
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const label = `${screen.name} at ${width}px`;
  try {
    const response = await page.goto(base + screen.route, { waitUntil: "load" });
    if (!response?.ok()) throw new Error(`${screen.route} answered ${response?.status()}`);
    await settle(page);
    if (screen.open) {
      await screen.open(page);
      await settle(page);
    }
    if (blocked.size) throw new Error(`the page's own content policy (lib/contentPolicy.ts) blocked ${[...blocked].join(", ")}`);
    // Every size here depends on the text's width, so a run on the fallback font would report other things.
    if (!(await page.evaluate(() => [...document.fonts].some((face) => face.status === "loaded")))) throw new Error("the web fonts did not load");
    const findings = (await page.evaluate(detectInPage, { tapTargetPx: TAP_TARGET_PX, touchMaxWidth: TOUCH_MAX_WIDTH })).filter(blocks);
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
    broken.push(`${label}: ${String(error.message).split("\n")[0]}`);
  } finally {
    await context.close();
  }
}

const queue = [...cells];
await Promise.all(Array.from({ length: jobs }, async () => {
  for (let cell = queue.shift(); cell; cell = queue.shift()) await check(cell);
}));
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
