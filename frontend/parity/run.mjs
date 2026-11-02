/**
 * 1-1 parity check between the boards in docs/redesign and the running app.
 *
 *   node parity/run.mjs [--update] [--only Main,Post] [--widths 1440,820,390,360] [--base URL] [--api URL]
 *
 * For every screen in screens.mjs, in dark and light, it loads the board and the app route, records the
 * computed style of the first element carrying each board class (typography, colour, spacing, radii, shadows,
 * motion), and compares them. A board class the app lacks, a differing value, or a board keyframe the app
 * lacks is a deviation. Each screen writes a unified diff to parity/out/. The run fails on any deviation
 * not listed in baseline.txt, so the list can shrink but never grow; `--update` rewrites it.
 * `--widths` repeats every screen at those viewport widths (boards respond through folio.css, so the board's own
 * tablet and phone layout is what the app is held to); `npm run parity:mobile` runs 820, 390 and 360. Boards that are
 * already a phone frame (Mobile, Mobile2) keep their own width.
 * Screenshots are saved with a pixel-difference figure, for review only: the app shows real data where the
 * boards show sample text, so a pixel gate waits until the seed matches the boards' sample data.
 */
import { chromium } from "playwright";
import { createTwoFilesPatch } from "diff";
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SCREENS, NOT_A_PAGE, THEMES, DEFAULT_VIEWPORT } from "./screens.mjs";
import { extractInPage } from "./extract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const boardsDir = resolve(here, "../../docs/redesign");
const outDir = join(here, "out");
const cacheDir = join(here, ".cache");
const baselinePath = join(here, "baseline.txt");

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const api = option("api", process.env.PARITY_API ?? "http://127.0.0.1:3001");
const only = option("only", "")?.split(",").filter(Boolean);
/** Viewport widths to compare each screen at; the first is the desktop default. */
const widths = option("widths", "").split(",").filter(Boolean).map(Number);
const passphrase = process.env.PARITY_PASSPHRASE ?? "";
/** Pages compared at once; each needs its own browser context, so this is bounded by memory, not CPU. */
const workers = Number(option("workers", process.env.PARITY_WORKERS ?? 6));
/** Screenshots and the pixel figure are for review only and cost most of a run, so they are opt-in. */
const withShots = flag("shots");

/** Board classes that exist only to scope the board's own page. */
const IGNORED_CLASSES = new Set(["fx", "t-dark", "t-light"]);
/** Properties compared as pixel lengths, within half a pixel. */
const LENGTHS = new Set([
  "fontSize", "lineHeight", "letterSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "borderTopLeftRadius", "borderTopWidth", "borderBottomWidth", "borderLeftWidth", "columnGap", "rowGap",
]);
const COLOURS = new Set(["color", "backgroundColor", "borderTopColor"]);

function sameValue(prop, a, b) {
  if (a === b) return true;
  if (LENGTHS.has(prop)) {
    const x = parseFloat(a), y = parseFloat(b);
    if (Number.isNaN(x) && Number.isNaN(y)) return true;
    // `normal` line height and letter spacing are what a 0 or an unset value computes to.
    return Math.abs((Number.isNaN(x) ? 0 : x) - (Number.isNaN(y) ? 0 : y)) <= 0.5;
  }
  if (COLOURS.has(prop)) {
    const parse = (s) => s.match(/[\d.]+/g)?.map(Number) ?? [];
    const [p, q] = [parse(a), parse(b)];
    return p.length === 4 && q.length === 4 && p.slice(0, 3).every((v, i) => Math.abs(v - q[i]) <= 3) && Math.abs(p[3] - q[3]) <= 0.05;
  }
  return false;
}

/** Board classes the kit names differently, by the naming contract in docs/redesign/IMPLEMENTATION.md. */
const KIT_NAMES = { tblw: "k-tbl", lb: "k-fld-l" };

/**
 * The app prefixes some boards' page-local classes (`c-card` is `cal-card`). `prefixes` lists the app prefixes a
 * screen uses; a board class matches the app class with the same part after its own prefix. The match is
 * reported in the diff, so a renamed class is compared instead of counted missing, and the rename itself is a
 * naming-rule deviation to fix per screen.
 */
function appClass(appClasses, boardClass, prefixes = []) {
  const direct = appClasses[boardClass] ?? appClasses[`k-${boardClass}`] ?? appClasses[KIT_NAMES[boardClass]];
  if (direct || !prefixes.length) return direct;
  const rest = boardClass.includes("-") ? boardClass.slice(boardClass.indexOf("-") + 1) : boardClass;
  for (const appPrefix of prefixes) {
    const match = appClasses[`${appPrefix}-${rest}`] ?? appClasses[`${appPrefix}-${boardClass}`];
    if (match) return match;
  }
  return undefined;
}

const NOT_STYLE = new Set(["tag", "text", "variants"]);

/** The board element and app element, among a class's variants, with the fewest differing properties. */
function closestPair(boardVariants, appVariants) {
  let best = null;
  for (const board of boardVariants) {
    for (const app of appVariants) {
      const all = Object.keys(board).filter((prop) => !NOT_STYLE.has(prop));
      const props = new Set(all.filter((prop) => !sameValue(prop, board[prop], app[prop])));
      const score = props.size + (board.tag === app.tag ? 0 : 1);
      if (!best || score < best.score) best = { board, app, score, mismatched: { all, props } };
    }
  }
  return [best.board, best.app, best.mismatched];
}

/** Compares one extraction pair; returns the deviation keys and the two texts for the unified diff. */
function compare(prefix, boardData, appData, prefixes, scaffold = []) {
  const deviations = [];
  const details = [];
  const boardLines = [];
  const appLines = [];
  for (const [name, boardRecord] of Object.entries(boardData.classes).sort(([a], [b]) => a.localeCompare(b))) {
    if (IGNORED_CLASSES.has(name) || scaffold.includes(name)) continue;
    const appEntry = appClass(appData.classes, name, prefixes);
    boardLines.push(`.${name} <${boardRecord.tag}>`);
    if (!appEntry) {
      deviations.push(`${prefix}|missing|.${name}`);
      for (const prop of Object.keys(boardRecord)) if (prop !== "tag" && prop !== "text" && prop !== "variants") boardLines.push(`  ${prop}: ${boardRecord[prop]}`);
      continue;
    }
    // A class can sit on different elements (a warning callout on the board, an info callout in the app); the pair
    // of board and app elements that differ least is the fair comparison.
    const [boardPick, appRecord, mismatched] = closestPair(boardRecord.variants ?? [boardRecord], appEntry.variants ?? [appEntry]);
    appLines.push(`.${name} <${appRecord.tag}>`);
    if (appRecord.tag !== boardPick.tag) deviations.push(`${prefix}|tag|.${name}`);
    for (const prop of mismatched.all) {
      const board = boardPick[prop];
      const app = appRecord[prop];
      boardLines.push(`  ${prop}: ${board}`);
      const equal = !mismatched.props.has(prop);
      appLines.push(`  ${prop}: ${equal ? board : app}`);
      if (!equal) {
        deviations.push(`${prefix}|style|.${name}|${prop}`);
        details.push(`.${name} ${prop}: board ${board} | app ${app}`);
      }
    }
  }
  const appBodies = new Set(Object.values(appData.keyframes));
  for (const [name, body] of Object.entries(boardData.keyframes)) {
    if (!appBodies.has(body)) deviations.push(`${prefix}|keyframes|@${name}`);
  }
  return { deviations, details, boardText: boardLines.join("\n") + "\n", appText: appLines.join("\n") + "\n" };
}

async function resolveRoutes() {
  const posts = await (await fetch(`${api}/api/posts`)).json();
  const slug = posts[0]?.slug;
  // The post the demo seed gives change notes and internal links, which the reader-feature sheets need.
  const featured = posts.find((post) => post.slug === "writing-a-lock-free-queue-from-scratch") ?? posts[0];
  return { slug, featured: featured?.slug, featuredTitle: featured?.title ?? featured?.slug };
}

/** Reports one browser crash so the Errors list has a group to draw; the parity database is a throwaway one. */
async function reportParityError() {
  await fetch(`${api}/api/errors`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Cannot read properties of undefined (reading 'map')", page: "/writing/raft", kind: "render" }),
  }).catch(() => {});
}

async function resolveWikiPage(browser) {
  const page = await browser.newPage();
  await page.goto(`${base}/wiki`, { waitUntil: "networkidle" });
  const href = await page.evaluate(() => [...document.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "").find((h) => /^\/wiki\/[^/]+\/[^/]+/.test(h)));
  await page.close();
  return href ?? "/wiki";
}

async function login() {
  if (!passphrase) return null;
  const response = await fetch(`${api}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passphrase }) });
  return response.ok ? (await response.json()).token : null;
}

/** Selects the first words of the first element matching `selector`, as a reader dragging across a sentence does. */
function selectWords(target) {
  // A string selects the first words of the element; { selector, text } selects exactly that text.
  const { selector, text } = typeof target === "string" ? { selector: target, text: null } : target;
  const element = document.querySelector(selector);
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (text && node && !node.textContent.includes(text)) node = walker.nextNode();
  const range = document.createRange();
  const from = text ? node.textContent.indexOf(text) : 0;
  range.setStart(node, from);
  range.setEnd(node, text ? from + text.length : Math.min(node.textContent.length, 40));
  const selection = getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event("selectionchange"));
  element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
}

/**
 * Features, Community and the moderation list only show their pieces when there is something to list, and a fresh
 * database has neither a Home order nor guestbook notes. Fills each only when it is empty, so a database the owner
 * has arranged is left alone.
 */
async function ensureFixtures(token) {
  const headers = { "content-type": "application/json", authorization: `Bearer ${token}` };
  const { slugs } = await (await fetch(`${api}/api/featured`)).json();
  if (slugs.length === 0) {
    const posts = await (await fetch(`${api}/api/posts`)).json();
    await fetch(`${api}/api/admin/featured`, { method: "PUT", headers, body: JSON.stringify({ slugs: posts.slice(0, 3).map((post) => post.slug) }) });
  }
  const terms = await (await fetch(`${api}/api/glossary`)).json();
  if (terms.length === 0) {
    const definition = "Writes a new value only if the location still holds the value that was read.";
    await fetch(`${api}/api/admin/glossary`, { method: "POST", headers, body: JSON.stringify({ term: "compare-and-swap", definition }) });
  }
  const known = await (await fetch(`${api}/api/admin/guestbook`, { headers })).json();
  if (known.length === 0) {
    const notes = [
      { name: "Maya", body: "Found you through the lock-free queue post. The step-through player is the best explanation of ABA I have seen." },
      { name: "Tomas", body: "Reading in the Aa panel at 18px on the train. Lovely." },
      { name: "Dana", email: "dana@example.com", body: "Hello! Your post on pacing in async Rust finally made select! click for me." },
    ];
    for (const note of notes) await fetch(`${api}/api/guestbook`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(note) });
    const waiting = await (await fetch(`${api}/api/admin/guestbook`, { headers })).json();
    for (const note of waiting.slice(0, 2)) await fetch(`${api}/api/admin/guestbook/${note.id}/approve`, { method: "POST", headers });
  }
}

/** Waits for what a step opens; if it has not appeared, moves the pointer off and back on once (a hover card needs the first pointerover to find its data loaded). */
async function awaitShown(page, step) {
  const shown = () => page.waitForSelector(step.waitFor, { state: "visible", timeout: 2500 }).then(() => true, () => false);
  if (await shown()) return;
  await page.mouse.move(2, 2);
  if (step.hover) await page.locator(step.hover).first().hover({ timeout: 4000 });
  if (!(await shown())) throw new Error(`${step.waitFor} did not appear`);
}

/** Opens each overlay in turn (a step can also move to another page of the app), records what it shows and closes it; the first element seen for a class wins. */
async function collectSteps(page, steps) {
  const merged = { classes: {}, keyframes: {}, failed: [] };
  const record = (data) => {
    merged.classes = { ...data.classes, ...merged.classes };
    merged.keyframes = { ...data.keyframes, ...merged.keyframes };
  };
  record(await page.evaluate(extractInPage));
  for (const step of steps) {
    try {
      if (step.goto) {
        await page.goto(new URL(step.goto, page.url()).href, { waitUntil: "networkidle" });
        await page.evaluate(() => document.fonts.ready);
      }
      if (step.top) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.waitForTimeout(500);
      }
      if (step.viewport) await page.setViewportSize(step.viewport);
      if (step.focusCanvas) await page.locator(".ProseMirror").first().click();
      if (step.clickSelector) await page.locator(step.clickSelector).first().click({ timeout: 4000 });
      if (step.hover) await page.locator(step.hover).first().hover({ timeout: 4000 });
      if (step.click) await page.getByRole(step.click.role, { name: step.click.name }).first().click({ timeout: 4000 });
      if (step.hover) await page.locator(step.hover).first().hover({ timeout: 4000 });
      if (step.waitFor) await awaitShown(page, step);
      if (step.select) await page.evaluate(selectWords, step.select);
      if (step.then) await page.getByRole(step.then.role, { name: step.then.name }).first().click({ timeout: 4000, force: true });
      if (step.press) await page.keyboard.press(step.press);
      await page.waitForTimeout(step.wait ?? 700);
      record(await page.evaluate(extractInPage));
    } catch (error) {
      if (process.env.PARITY_VERBOSE) await page.screenshot({ path: `/tmp/fail-${step.name}.png` });
      if (process.env.PARITY_VERBOSE) console.error(`step ${step.name}: ${String(error.message).split("\n").slice(0, 8).join(" | ")}`);
      merged.failed.push(step.name);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  return merged;
}

async function collect(browser, { url, theme, viewport, token, press, type, steps, storage = {} }) {
  const context = await browser.newContext({ viewport, colorScheme: theme });
  await context.addInitScript(([mode, jwt, extra]) => {
    try {
      localStorage.setItem("folio-mode", mode);
      if (jwt) localStorage.setItem("folio_token", jwt);
      for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value);
    } catch { /* storage unavailable: the page renders without it */ }
  }, [theme, token, storage]);
  // Headless Chromium has no voices, so a real utterance fails at once and the Listen highlight never shows.
  // The stub speaks silently and never ends, which is what a long utterance looks like from the page.
  await context.addInitScript(() => {
    window.SpeechSynthesisUtterance ??= class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak() {}, cancel() {}, pause() {}, resume() {}, getVoices: () => [], speaking: true, paused: false } });
  });
  const page = await context.newPage();
  const response = await page.goto(url, { waitUntil: "networkidle" }).catch(() => null);
  const status = response?.status() ?? 0;
  if (press) {
    await page.keyboard.press(press);
    await page.waitForTimeout(700);
    if (type) {
      await page.keyboard.type(type);
      await page.waitForTimeout(400);
    }
  }
  // Fonts decide text metrics; the rest is the boards' entry animations finishing.
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  const data = steps ? await collectSteps(page, steps) : await page.evaluate(extractInPage);
  const shot = withShots ? await page.screenshot() : null;
  await context.close();
  return { data, shot, status };
}

/**
 * The board side of a comparison only changes when the board file or the extractor does, so it is read from
 * `.cache/` keyed by their hashes instead of being loaded again.
 */
function boardKey(boardFile, theme, viewport, press) {
  const hash = createHash("sha1");
  hash.update(readFileSync(boardFile));
  hash.update(readFileSync(join(here, "extract.mjs")));
  hash.update(readFileSync(join(boardsDir, "folio.css")));
  hash.update(JSON.stringify([theme, viewport, press ?? null]));
  return hash.digest("hex");
}

async function boardSide(browser, screen, theme, viewport) {
  const boardFile = join(boardsDir, `${screen.board}.dc.html`);
  const file = join(cacheDir, `${boardKey(boardFile, theme, viewport, null)}.json`);
  if (existsSync(file) && !withShots) return JSON.parse(readFileSync(file, "utf8"));
  const collected = await collect(browser, { url: pathToFileURL(boardFile).href, theme, viewport });
  writeFileSync(file, JSON.stringify({ data: collected.data, status: collected.status }));
  return collected;
}

/** Runs `jobs` with at most `limit` in flight, keeping the results in order. */
async function pool(jobs, limit) {
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, jobs.length) }, async () => {
      while (next < jobs.length) {
        const index = next++;
        results[index] = await jobs[index]();
      }
    }),
  );
  return results;
}

/** Percentage of pixels that differ by more than a small tolerance, computed in a blank page's canvas. */
async function pixelDifference(browser, boardShot, appShot) {
  const page = await browser.newPage();
  const percent = await page.evaluate(async ([a, b]) => {
    const load = (b64) => new Promise((ok) => { const img = new Image(); img.onload = () => ok(img); img.src = `data:image/png;base64,${b64}`; });
    const [x, y] = await Promise.all([load(a), load(b)]);
    const width = Math.min(x.width, y.width), height = Math.min(x.height, y.height);
    const read = (img) => { const c = document.createElement("canvas"); c.width = width; c.height = height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, width, height).data; };
    const [p, q] = [read(x), read(y)];
    let differing = 0;
    for (let i = 0; i < p.length; i += 4) {
      if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 24) differing += 1;
    }
    return (differing / (width * height)) * 100;
  }, [boardShot.toString("base64"), appShot.toString("base64")]);
  await page.close();
  return percent;
}

/** Phones are tall and narrow; wider screens keep the desktop height. */
function viewportFor(width) {
  return { width, height: width <= 480 ? 844 : width <= 900 ? 1180 : DEFAULT_VIEWPORT.height };
}

mkdirSync(outDir, { recursive: true });
mkdirSync(cacheDir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PARITY_CHROMIUM });
const known = new Set(existsSync(baselinePath) ? readFileSync(baselinePath, "utf8").split("\n").filter(Boolean) : []);
const routeData = await resolveRoutes();
routeData.wikiPage = await resolveWikiPage(browser);
const token = await login();
if (SCREENS.some((screen) => screen.seedsError && (!only.length || only.includes(screen.board)))) await reportParityError();
if (token) await ensureFixtures(token);

const all = new Set();
const summary = [];
const jobs = [];
for (const screen of SCREENS) {
  if (only.length && !only.includes(screen.board)) continue;
  if (screen.auth && !token) { summary.push(`${screen.board}: skipped (set PARITY_PASSPHRASE)`); continue; }
  const route = typeof screen.route === "function" ? screen.route(routeData) : screen.route;
  if (screen.viewport && widths.length) continue;
  const requested = screen.viewport ? [screen.viewport] : widths.length ? widths.map((width) => viewportFor(width)) : [DEFAULT_VIEWPORT];
  for (const appViewport of requested) for (const theme of THEMES) {
    const boardViewport = screen.phoneFrame ? DEFAULT_VIEWPORT : appViewport;
    jobs.push(async () => {
      const prefix = `${screen.board}|${theme}|${appViewport.width}`;
      const [board, app] = await Promise.all([
        boardSide(browser, screen, theme, boardViewport),
        collect(browser, { url: `${base}${route}`, theme, viewport: appViewport, token: screen.auth ? token : null, press: screen.press, type: screen.type, storage: screen.storage?.(routeData), steps: screen.steps?.map((step) => (typeof step.goto === "function" ? { ...step, goto: step.goto(routeData) } : step)) }),
      ]);
      const { deviations, details, boardText, appText } = compare(prefix, board.data, app.data, screen.prefixes, screen.scaffold);
      // A page that errors is the worst deviation: the board shows a working screen.
      const expected = screen.expectStatus ?? 200;
      for (const step of app.data.failed ?? []) deviations.push(`${prefix}|step|${step}`);
      if (app.status !== expected) deviations.push(`${prefix}|status|${route}|${app.status}`);
      deviations.forEach((d) => all.add(d));
      const name = `${screen.board}-${theme}-${appViewport.width}`;
      writeFileSync(join(outDir, `${name}.diff`), createTwoFilesPatch(`board/${screen.board}`, `app${route}`, boardText, appText, "", "", { context: 2 }));
      writeFileSync(join(outDir, `${name}.values.txt`), details.join("\n") + "\n");
      let pixels = "";
      if (withShots && board.shot) {
        writeFileSync(join(outDir, `${name}.board.png`), board.shot);
        writeFileSync(join(outDir, `${name}.app.png`), app.shot);
        pixels = `, ${(await pixelDifference(browser, board.shot, app.shot)).toFixed(1)}% pixels differ (review only)`;
      }
      const added = deviations.filter((d) => !known.has(d)).length;
      return { order: jobs.length, line: `${name}: ${deviations.length} deviations (${added} new)${pixels}` };
    });
  }
}
const started = Date.now();
const done = await pool(jobs, workers);
summary.push(...done.map((d) => d.line));
await browser.close();
summary.push(`\n${jobs.length} comparisons in ${((Date.now() - started) / 1000).toFixed(1)}s with ${workers} workers`);

const fresh = [...all].filter((d) => !known.has(d)).sort();
/** A baseline line is `Board|theme|width|…`; a run only judges the boards and widths it compared. */
const inScope = (line) => {
  const [board, , width] = line.split("|");
  const screen = SCREENS.find((candidate) => candidate.board === board);
  // Screens with a fixed viewport (the phone-frame boards) are not repeated per width: only a default run judges them.
  const judgedWidths = screen?.viewport ? (widths.length ? [] : [screen.viewport.width]) : widths.length ? widths : [DEFAULT_VIEWPORT.width];
  return (!only.length || only.includes(board)) && judgedWidths.includes(Number(width));
};
const fixed = [...known].filter((d) => !all.has(d) && inScope(d));
console.log(summary.join("\n"));
console.log(`\nBoards with no page of their own:\n${Object.entries(NOT_A_PAGE).map(([k, v]) => `  ${k}: ${v}`).join("\n")}`);
if (flag("update")) {
  const merged = new Set([...known].filter((d) => !inScope(d)).concat([...all]));
  writeFileSync(baselinePath, [...merged].sort().join("\n") + "\n");
  console.log(`\nbaseline.txt rewritten: ${merged.size} known deviations`);
  process.exit(0);
}
if (fixed.length) console.log(`\n${fixed.length} known deviations are fixed; run with --update to shrink baseline.txt.`);
if (fresh.length) {
  console.error(`\n${fresh.length} NEW deviations from the boards (see parity/out/*.diff):\n${fresh.join("\n")}`);
  process.exit(1);
}
console.log("\nNo deviations beyond the baseline.");
