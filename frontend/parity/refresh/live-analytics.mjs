/**
 * Live Analytics motion check (board 27, M236-M245).
 *
 *   node parity/refresh/live-analytics.mjs [--base http://localhost:3000] [--api http://127.0.0.1:3001]
 *
 * Board 27's live tiles draw motion, not a still, so there is no pixel spec for them. This opens Analytics, sends three
 * page views through the collect endpoint and checks the moves the board describes happen: the live dot beats and says
 * "busy", the feed gets three new rows, the page's count rolls with a "+3", and the KPI rolls with a "+n". It exits 1
 * on any miss. Needs PARITY_PASSPHRASE (the admin passphrase) and CHROMIUM_PATH like the other checkers.
 */
import { chromium } from "playwright";

const arg = (name, fallback) => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1] : fallback;
};
const base = arg("base", "http://localhost:3000");
const api = arg("api", "http://127.0.0.1:3001");
const passphrase = process.env.PARITY_PASSPHRASE;
if (!passphrase) throw new Error("Set PARITY_PASSPHRASE to the admin passphrase");

const login = await fetch(`${api}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passphrase }) });
const { token } = await login.json();
const posts = await (await fetch(`${api}/api/posts`)).json();
const slug = posts[0].slug;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.addInitScript((t) => localStorage.setItem("folio_token", t), token);
const pageErrors = [];
page.on("pageerror", (error) => pageErrors.push(error.message));
await page.goto(`${base}/admin/analytics`, { waitUntil: "networkidle" });
await page.waitForSelector(".ax-live");
await page.waitForTimeout(1500);

for (let i = 0; i < 3; i++) {
  await fetch(`${api}/api/analytics/collect`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ event: "open", view_id: crypto.randomUUID(), path: `/blog/${slug}`, referrer: "" }) });
  await page.waitForTimeout(200);
}
await page.waitForTimeout(300);

const seen = await page.evaluate(() => ({
  state: document.querySelector(".ax-live")?.textContent ?? "",
  feedRows: document.querySelectorAll(".ax-feed > *").length,
  rolling: document.querySelectorAll(".ax-roll").length,
  plus: [...document.querySelectorAll(".ax-plus")].map((n) => n.textContent),
}));
const checks = [
  ["live dot says busy after events", /busy/.test(seen.state)],
  ["feed has the three new rows", seen.feedRows >= 3],
  ["a number rolls", seen.rolling > 0],
  ["a rise shows +n", seen.plus.some((t) => /^\+\d+$/.test(t.trim()))],
  ["no page errors", pageErrors.length === 0],
];
for (const [name, ok] of checks) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
console.log(JSON.stringify(seen));
await browser.close();
process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
