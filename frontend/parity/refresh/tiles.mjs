/**
 * Tile parity: does the app draw a refresh board's tile exactly as the board does?
 *
 *   node parity/refresh/tiles.mjs [--only M278,M12] [--base URL] [--api URL] [--out DIR] [--themes dark]
 *
 * For every spec in specs.mjs it finds the tile on its board (the box whose tag starts with the plan item, such as
 * "M278"), finds the same part in the app, and compares them three ways: the pixels of both element screenshots
 * (a side-by-side with a diff image goes to the out folder), every visible item's box and computed style (see
 * measure.mjs), and what the page says. Any difference fails the run: the owner's rule is no deviation.
 * Spec fields are documented in specs.mjs.
 */
import { chromium } from "playwright";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { compareTiles, measureInPage, STYLE_PROPS } from "./measure.mjs";

export const here = dirname(fileURLToPath(import.meta.url));
const boardsDir = resolve(here, "../../../docs/redesign");

/** Pixels that differ as a share of the tile; the boards' fonts and the app's render the same, so this is tight. */
const DEFAULT_MAX_PIXEL_RATIO = 0.01;

async function boardRoot(page, spec) {
  // Boards that draw a part outside a tagged `.mx3-t` tile (13 and 23) name it directly; `boardNth` picks which visible match.
  if (spec.boardStage) {
    const direct = page.locator(spec.boardStage).filter({ visible: true }).nth(spec.boardNth ?? 0);
    if ((await direct.count()) === 0) throw new Error(`${spec.id}: nothing matches ${spec.boardStage} on ${spec.board}`);
    return direct;
  }
  // The board runtime keeps a hidden copy of the template, so only a visible tile counts.
  const stage = page.locator(".mx3-t", { has: page.locator(".tag", { hasText: new RegExp(`\\b${spec.id}\\b`) }) }).filter({ visible: true }).first().locator(".mx3-st");
  if ((await stage.count()) === 0) throw new Error(`${spec.id}: no tile with that tag on ${spec.board}`);
  const root = spec.boardRoot ? stage.locator(spec.boardRoot).filter({ visible: true }).first() : stage;
  if ((await root.count()) === 0) throw new Error(`${spec.id}: nothing matches ${spec.boardRoot} in the tile`);
  return root;
}

async function loadSide(browser, { url, viewport, theme, token, setup, root, boardTile }) {
  const context = await browser.newContext({ viewport, colorScheme: theme, deviceScaleFactor: 1, hasTouch: viewport.width <= 820, isMobile: false });
  await context.addInitScript(([mode, jwt]) => {
    try { localStorage.setItem("folio-mode", mode); if (jwt) localStorage.setItem("folio_token", jwt); } catch { /* a page without storage */ }
  }, [theme, token ?? null]);
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "load" });
  await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
  await page.waitForTimeout(300);
  let handle;
  if (boardTile) handle = await boardRoot(page, boardTile);
  else {
    if (setup) await setup(page);
    handle = page.locator(root).filter({ visible: true }).first();
    await handle.waitFor({ state: "visible", timeout: 10_000 });
  }
  if (setup && boardTile) await setup(page, handle);
  return { context, page, handle };
}

async function measure(handle, { withText }) {
  const marker = `parity-${Math.random().toString(36).slice(2)}`;
  await handle.evaluate((element, id) => element.setAttribute("data-parity-root", id), marker);
  const measured = await handle.page().evaluate(measureInPage, { rootSelector: `[data-parity-root="${marker}"]`, stageSelector: null, props: STYLE_PROPS, withText });
  await handle.evaluate((element) => element.removeAttribute("data-parity-root"));
  return measured;
}

function stitch(images, gap = 12) {
  const height = Math.max(...images.map((image) => image.height));
  const width = images.reduce((sum, image) => sum + image.width, 0) + gap * (images.length - 1);
  const out = new PNG({ width, height });
  out.data.fill(16);
  let x = 0;
  for (const image of images) { PNG.bitblt(image, out, 0, 0, image.width, image.height, x, 0); x += image.width + gap; }
  return out;
}

/** Pixel difference over the larger of the two shots; the missing area counts as different. */
export function pixelDiff(boardPng, appPng) {
  const width = Math.max(boardPng.width, appPng.width);
  const height = Math.max(boardPng.height, appPng.height);
  const pad = (png) => { const out = new PNG({ width, height }); out.data.fill(0); PNG.bitblt(png, out, 0, 0, png.width, png.height, 0, 0); return out; };
  const [a, b] = [pad(boardPng), pad(appPng)];
  const diff = new PNG({ width, height });
  const different = pixelmatch(a.data, b.data, diff.data, width, height, { threshold: 0.1 });
  return { ratio: different / (width * height), diff, board: a, app: b };
}

export async function runSpec(browser, spec, { base, token, outDir, theme }) {
  const viewport = spec.viewport ?? { width: 1440, height: 900 };
  const boardUrl = pathToFileURL(join(boardsDir, `${spec.board}.dc.html`)).href;
  const appUrl = spec.app.url ?? `${base}${spec.app.route}`;
  const [boardSide, appSide] = await Promise.all([
    loadSide(browser, { url: boardUrl, viewport: { width: 1504, height: 900 }, theme, boardTile: spec, setup: spec.board_setup }),
    loadSide(browser, { url: appUrl, viewport, theme, token: spec.app.auth ? token : null, setup: spec.app.setup, root: spec.app.root }),
  ]);
  const textMode = spec.text ?? "exact";
  const [boardData, appData] = [await measure(boardSide.handle, { withText: textMode === "exact" }), await measure(appSide.handle, { withText: textMode === "exact" })];
  const differences = compareTiles(boardData, appData, { tolerancePx: spec.tolerancePx, textMode, ignoreStyle: spec.ignoreStyle, ignoreExtra: spec.ignoreExtra });
  const [boardPng, appPng] = [PNG.sync.read(await boardSide.handle.screenshot()), PNG.sync.read(await appSide.handle.screenshot())];
  const { ratio, diff, board, app } = pixelDiff(boardPng, appPng);
  const limit = spec.maxPixelRatio ?? DEFAULT_MAX_PIXEL_RATIO;
  if (ratio > limit) differences.push({ kind: "pixels", severity: "error", message: `${(ratio * 100).toFixed(2)}% of the pixels differ (limit ${(limit * 100).toFixed(2)}%)` });
  const name = `${spec.id}-${theme}`;
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, `${name}.png`), PNG.sync.write(stitch([board, app, diff])));
  await boardSide.context.close();
  await appSide.context.close();
  return { id: spec.id, name: spec.name, theme, ratio, differences, image: `${name}.png` };
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name, fallback) => { const at = args.indexOf(`--${name}`); return at >= 0 ? args[at + 1] : fallback; };
  const only = option("only", "").split(",").filter(Boolean);
  const themes = option("themes", "dark").split(",").filter(Boolean);
  const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
  const api = option("api", process.env.PARITY_API ?? "http://127.0.0.1:3001");
  const outDir = resolve(option("out", join(here, "..", "tiles-out")));
  const { TILES } = await import("./specs.mjs");
  let token = null;
  if (process.env.PARITY_PASSPHRASE) {
    const response = await fetch(`${api}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passphrase: process.env.PARITY_PASSPHRASE }) });
    if (response.ok) token = (await response.json()).token;
  }
  const specs = TILES.filter((spec) => only.length === 0 || only.includes(spec.id));
  if (specs.length === 0) { console.log("No tile specs selected (add them in parity/refresh/specs.mjs)."); return; }
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const results = [];
  for (const spec of specs) for (const theme of themes) {
    try { results.push(await runSpec(browser, spec, { base, token, outDir, theme })); }
    catch (error) { results.push({ id: spec.id, name: spec.name, theme, ratio: 1, differences: [{ kind: "run", severity: "error", message: String(error.message ?? error).split("\n")[0] }] }); }
  }
  await browser.close();
  const lines = ["# Tile parity", ""];
  for (const result of results) {
    lines.push(`## ${result.id} ${result.name ?? ""} (${result.theme}): ${result.differences.length === 0 ? "matches the board" : `${result.differences.length} difference(s)`}`);
    if (result.image) lines.push(`![${result.id}](${result.image})`);
    for (const difference of result.differences.slice(0, 40)) lines.push(`- **${difference.kind}** ${difference.message}`);
    lines.push("");
  }
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "report.md"), lines.join("\n"));
  writeFileSync(join(outDir, "report.json"), JSON.stringify(results, null, 1));
  for (const result of results) console.log(`${result.differences.length === 0 ? "ok  " : "FAIL"} ${result.id} ${result.theme}${result.differences.length ? `  ${result.differences.length} difference(s), first: ${result.differences[0].message}` : ""}`);
  console.log(`Report: ${join(outDir, "report.md")}`);
  process.exit(results.some((result) => result.differences.length) ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
