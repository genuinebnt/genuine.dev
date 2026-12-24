/**
 * The Safari check: opens the public pages at the width of a phone in Chromium and in WebKit, the engine of Safari and of every
 * browser on an iPhone, and fails when a page does not open there or a drawing lacks a part that Chromium draws.
 *
 *   node parity/review/safari.mjs [--only post-diagrams,/writing/some-post] [--base URL] [--api URL] [--jobs 4]
 *
 * Needs the site and API running on seeded content. What differs is kept from both browsers in parity/safari-out/.
 * It is the engine and not the phone: Safari's own address bar, its gestures and iOS are not here.
 */
import { chromium, webkit } from "playwright";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { drawingsOf, missingPart } from "./drawings.mjs";
import { SCREENS } from "./layout-screens.mjs";
import { api, base, inParallel, option, settle } from "./site.mjs";
import { plainSite } from "../plainSite.mjs";

const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: "reduce", colorScheme: "light" };
const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "safari-out");
const only = option("only", "").split(",").filter(Boolean);

/** Every page a reader can open by its address, and every article. */
async function routes() {
  const pages = SCREENS.filter((screen) => !screen.auth && !screen.open && !screen.storage && !screen.route.includes("festival=") && (!screen.widths || screen.widths.includes(PHONE.viewport.width)));
  const posts = await fetch(`${api}/api/posts`).then((answer) => answer.json());
  const named = [...pages.map(({ name, route }) => ({ name, route })), ...posts.map(({ slug }) => ({ name: slug, route: `/writing/${slug}` }))];
  const once = named.filter(({ route }, at) => named.findIndex((other) => other.route === route) === at);
  return once.filter(({ name, route }) => only.length === 0 || only.includes(name) || only.includes(route));
}

async function pageIn(browser, route) {
  const context = await browser.newContext(PHONE);
  await plainSite(context);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    let crashed = false;
    page.on("crash", () => (crashed = true));
    try {
      await page.goto(base + route, { waitUntil: "load" });
      await settle(page);
      return { drawings: await drawingsOf(page), words: await page.evaluate(() => document.body.innerText) };
    } catch (error) {
      throw new Error(crashed ? "the page crashed" : String(error.message).split("\n")[0]);
    }
  } finally {
    await context.close().catch(() => {});
  }
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const started = Date.now();
const [chrome, safari] = await Promise.all([chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }), webkit.launch()]);
const pages = await routes();
const problems = [];
let compared = 0;

await inParallel(pages, Number(option("jobs", "4")), async ({ name, route }) => {
  try {
    const [{ drawings: there, words: wordsThere }, { drawings: here, words: wordsHere }] = [await pageIn(chrome, route), await pageIn(safari, route)];
    if (there.length !== here.length) {
      problems.push(`${route}: ${there.length} drawings in Chromium, ${here.length} in WebKit`);
      // A drawing that is not there leaves no picture; the page's words tell one that came without its data from one drawn wrong.
      writeFileSync(join(outDir, `${name}-chromium.txt`), wordsThere);
      writeFileSync(join(outDir, `${name}-webkit.txt`), wordsHere);
    }
    for (const [at, drawing] of there.entries()) {
      const twin = here[at];
      if (!twin) continue;
      compared += 1;
      if (drawing.parts.length !== twin.parts.length) problems.push(`${route}: ${drawing.name}: ${drawing.parts.length} screens of it in Chromium, ${twin.parts.length} in WebKit`);
      for (const [part, { picture, left, top }] of drawing.parts.entries()) {
        const other = twin.parts[part];
        const missing = other && missingPart(picture, other.picture);
        if (!missing) continue;
        problems.push(`${route}: ${drawing.name}, seen from ${left}, ${top}: ${missing.why}`);
        writeFileSync(join(outDir, `${name}-${at + 1}-${part + 1}-chromium.png`), picture);
        writeFileSync(join(outDir, `${name}-${at + 1}-${part + 1}-webkit.png`), other.picture);
      }
    }
  } catch (error) {
    problems.push(`${route}: ${error.message}`);
  }
});
await Promise.all([chrome.close(), safari.close()]);

console.log(`${pages.length} pages and ${compared} drawings compared in ${Math.round((Date.now() - started) / 1000)} seconds`);
if (problems.length) console.error(`\n${problems.length} not as in Chromium:\n  ${problems.sort().join("\n  ")}`);
process.exit(problems.length ? 1 : 0);
