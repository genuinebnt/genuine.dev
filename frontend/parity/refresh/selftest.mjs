/**
 * Golden cases for the tile checker: the same tile must match itself, and a tile changed in one known way must fail in
 * that way. The "app" here is the board itself with a change applied, so no server is needed.
 *
 *   node parity/refresh/selftest.mjs
 */
import { chromium } from "playwright";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { runSpec } from "./tiles.mjs";
import { compareTiles } from "./measure.mjs";

const board = "Refresh28-Agentic-cards";
const url = pathToFileURL(resolve(new URL(".", import.meta.url).pathname, `../../../docs/redesign/${board}.dc.html`)).href;
const root = '.mx3-t:has(.tag:has-text("M278")) .mx10-pc';
const outDir = mkdtempSync(join(tmpdir(), "tiles-"));
let failed = 0;
const check = (name, ok, detail = "") => { if (!ok) failed += 1; console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${detail}`}`); };

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const attempt = (changes) => runSpec(browser, {
  id: "M278", name: "Proposal card", board, boardRoot: ".mx10-pc", viewport: { width: 1504, height: 900 },
  app: { url, root, setup: changes },
}, { base: "", token: null, outDir, theme: "dark" });
/** The board runtime keeps a hidden copy of each tile, so changes are applied to the visible one only. */
const change = (apply) => async (page) => {
  await page.evaluate(() => {
    const tile = [...document.querySelectorAll(".mx3-t")].find((candidate) => candidate.getClientRects().length && candidate.querySelector(".tag")?.textContent.includes("M278"));
    tile.setAttribute("data-selftest", "");
  });
  await apply(page);
};
const kinds = (result) => new Set(result.differences.map((difference) => difference.kind));

const same = await attempt(null);
check("a tile matches itself", same.differences.length === 0, JSON.stringify(same.differences));

const padded = await attempt(change((page) => page.addStyleTag({ content: "[data-selftest] .mx10-pc{padding:18px 12px}" })));
check("more padding changes the size, the boxes and the pixels", kinds(padded).has("size") && kinds(padded).has("box") && kinds(padded).has("pixels"), [...kinds(padded)].join(","));

const lighter = await attempt(change((page) => page.addStyleTag({ content: "[data-selftest] .mx10-new{font-weight:500!important}" })));
check("a lighter title is a style difference", kinds(lighter).has("style") && lighter.differences.some((difference) => difference.message.includes("fontWeight")), JSON.stringify(lighter.differences));

const reworded = await attempt(change((page) => page.evaluate(() => { document.querySelector("[data-selftest] .mx10-btns .mx8-btn.p").textContent = "Accept"; })));
check("different copy is a text difference", kinds(reworded).has("text"), [...kinds(reworded)].join(","));

const missing = await attempt(change((page) => page.evaluate(() => { document.querySelector("[data-selftest] .mx10-eff").remove(); })));
check("a dropped line is reported missing", kinds(missing).has("missing"), [...kinds(missing)].join(","));

const nudged = await attempt(change((page) => page.addStyleTag({ content: "[data-selftest] .mx10-btns{margin-left:3px}" })));
check("a 3px nudge is caught", kinds(nudged).has("box"), [...kinds(nudged)].join(","));

const slack = compareTiles(
  { width: 100, height: 50, items: [{ tag: "b", text: "A", control: false, x: 10, y: 10, width: 40, height: 20, style: {} }] },
  { width: 100, height: 50, items: [{ tag: "b", text: "A", control: false, x: 11, y: 10.5, width: 40, height: 20, style: {} }] },
);
check("a 1px difference is inside the tolerance", slack.length === 0, JSON.stringify(slack));

await browser.close();
process.exit(failed ? 1 : 0);
