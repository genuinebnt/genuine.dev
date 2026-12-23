/**
 * Performance budget: loads Home, Writing and one Post in Chromium with a phone viewport and
 * checks largest contentful paint, layout shift and script bytes against perf-budget.json.
 *
 *   node perf/budget.mjs [--base URL] [--api URL] [--print]
 *
 * Run it against a production build (`next start`), never `next dev`. LCP is lab time on whatever
 * machine runs this, so the limits carry headroom for a shared CI runner; CLS and script size are
 * deterministic and are the tight ones. `--print` reports the numbers without failing, for choosing limits.
 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { plainSite } from "../parity/plainSite.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const api = option("api", process.env.PARITY_API ?? "http://127.0.0.1:3001");
const printOnly = args.includes("--print");
const budget = JSON.parse(readFileSync(join(here, "../perf-budget.json"), "utf8"));

const posts = await (await fetch(`${api}/api/posts`)).json();
const firstPost = posts[0]?.slug;
if (!firstPost) throw new Error("no published post to measure; seed the API first");

/** Records LCP and CLS for the life of the page. */
const observeVitals = () => {
  window.__vitals = { lcp: 0, cls: 0 };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__vitals.lcp = entry.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__vitals.cls += entry.value;
  }).observe({ type: "layout-shift", buffered: true });
};

async function measure(browser, path) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await plainSite(context);
  const page = await context.newPage();
  await page.addInitScript(observeVitals);
  let scriptBytes = 0;
  page.on("requestfinished", async (request) => {
    if (request.resourceType() !== "script") return;
    scriptBytes += (await request.sizes()).responseBodySize;
  });
  await page.goto(base + path, { waitUntil: "networkidle" });
  // Layout shift keeps accruing until the reader interacts; give late shifts a moment to land.
  await page.waitForTimeout(1500);
  const { lcp, cls } = await page.evaluate(() => window.__vitals);
  await context.close();
  return { lcpMs: Math.round(lcp), cls: Number(cls.toFixed(4)), scriptKb: Math.round(scriptBytes / 1024) };
}

const browser = await chromium.launch();
const failures = [];
for (const [name, limits] of Object.entries(budget.pages)) {
  const path = limits.path.replace(":firstPost", firstPost);
  const result = await measure(browser, path);
  console.log(`${name.padEnd(8)} lcp ${result.lcpMs}ms · cls ${result.cls} · scripts ${result.scriptKb}KB`);
  for (const metric of ["lcpMs", "cls", "scriptKb"]) {
    if (result[metric] > limits[metric]) failures.push(`${name}: ${metric} ${result[metric]} is over the budget of ${limits[metric]}`);
  }
}
await browser.close();

if (failures.length > 0 && !printOnly) {
  console.error(`\n${failures.join("\n")}`);
  process.exit(1);
}
