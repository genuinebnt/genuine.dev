/**
 * Raw-markup leak check: no public page may show markdown, wikilink or directive source as text.
 *
 *   node parity/leaks.mjs [--base URL] [--api URL]
 *
 * Visits the public pages and every seeded post and wiki page, drops code blocks (which may legitimately show
 * such syntax) and fails on any visible text that still holds `[[wikilink]]`, `:::`, `::directive{...}`,
 * `{{template}}`, a markdown link `](…)` or a stray code fence. Exits 1 and prints the page and the snippet.
 */
import { chromium } from "playwright";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const api = option("api", process.env.PARITY_API ?? "http://127.0.0.1:3001");

const LEAKS = [
  [/\[\[[^\]]+\]\]/, "wikilink source"],
  [/^:::/m, "container directive fence"],
  [/::[a-z][\w-]*\{[^}]*\}/i, "leaf directive source"],
  [/\{\{[^}]+\}\}/, "template placeholder"],
  [/\]\((?:\/|https?:)[^)]*\)/, "markdown link source"],
  [/^```/m, "code fence"],
];

/** Visible text with code, scripts and SVG removed. */
function visibleText() {
  const clone = document.body.cloneNode(true);
  for (const node of clone.querySelectorAll("pre, code, script, style, svg, noscript, textarea")) node.remove();
  return clone.innerText ?? clone.textContent ?? "";
}

async function pagesToCheck(browser) {
  const posts = await (await fetch(`${api}/api/posts`)).json();
  // /graph is left out: its legend prints the `[[wikilink]]` syntax as a label.
  const fixed = ["/", "/writing", "/series", "/topics", "/wiki", "/discover"];
  const page = await browser.newPage();
  await page.goto(`${base}/wiki`, { waitUntil: "networkidle" });
  const wikiPages = await page.evaluate(() =>
    [...new Set([...document.querySelectorAll("a")].map((a) => a.getAttribute("href") ?? "").filter((href) => /^\/wiki\/[^/]+\/[^/]+/.test(href)))],
  );
  await page.close();
  return [...fixed, ...posts.map((post) => `/writing/${post.slug}`), ...wikiPages];
}

const browser = await chromium.launch(process.env.PARITY_CHROMIUM ? { executablePath: process.env.PARITY_CHROMIUM } : {});
const urls = await pagesToCheck(browser);
const failures = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
let next = 0;
async function worker() {
  const page = await context.newPage();
  while (next < urls.length) {
    const path = urls[next++];
    const response = await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" }).catch(() => null);
    if (!response || response.status() >= 400) {
      failures.push(`${path}: HTTP ${response?.status() ?? "no response"}`);
      continue;
    }
    await page.waitForLoadState("networkidle").catch(() => {});
    const text = await page.evaluate(visibleText);
    for (const [pattern, label] of LEAKS) {
      const match = text.match(pattern);
      if (match) failures.push(`${path}: ${label}: ${JSON.stringify(text.slice(Math.max(0, match.index - 30), match.index + 70))}`);
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);
await browser.close();

console.log(`${urls.length} pages checked for raw markup`);
if (failures.length) {
  console.error(`\n${failures.length} leak(s):\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("No raw markup on any page.");
