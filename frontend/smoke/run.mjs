/**
 * Browser smoke test against a running site: the pages load, the shared chrome works, and the
 * reader's comfort settings stick across a reload.
 *
 *   node smoke/run.mjs [--base http://localhost:3107]
 *
 * Needs the site and API running (CI starts them for the parity job). Prints one line per check
 * and exits 1 if any fails.
 */
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";

const baseFlag = process.argv.indexOf("--base");
const base = baseFlag > 0 ? process.argv[baseFlag + 1] : "http://localhost:3107";

const checks = [
  ["home renders with a title and a header", async (page) => {
    const response = await page.goto(base + "/");
    assert(response?.ok(), "home did not answer 2xx");
    assert((await page.title()).length > 0, "empty <title>");
    assert((await page.locator("header").count()) > 0, "no header");
  }],
  ["writing index lists posts", async (page) => {
    const response = await page.goto(base + "/writing");
    assert(response?.ok(), "/writing did not answer 2xx");
    assert((await page.locator("main a[href^='/writing/']").count()) > 0, "no post links");
  }],
  ["an unknown path shows the 404 page", async (page) => {
    const response = await page.goto(base + "/no-such-page-here");
    assert(response?.status() === 404, `expected 404, got ${response?.status()}`);
  }],
  ["Ctrl+K opens the search palette and Escape closes it", async (page) => {
    await page.goto(base + "/");
    await page.keyboard.press("Control+k");
    await page.getByRole("dialog", { name: "Search" }).waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Search" }).waitFor({ state: "detached", timeout: 5000 });
  }],
  ["page size and high contrast persist across a reload", async (page) => {
    await page.goto(base + "/");
    await page.keyboard.press("Control+Shift+L");
    const popover = page.getByRole("dialog", { name: "Appearance" });
    await popover.waitFor({ timeout: 5000 });
    await popover.getByRole("button", { name: "110%" }).click();
    await popover.getByRole("switch", { name: "High contrast" }).click();
    await page.reload();
    const attr = (name) => page.evaluate((n) => document.documentElement.getAttribute(n), name);
    assert((await attr("data-zoom")) === "110", "zoom not restored");
    assert((await attr("data-contrast")) === "high", "contrast not restored");
  }],
  ...["/", "/writing", "/wiki", "/til", "/changelog", "/glossary", "/topics", "/discover", "/graph", "/status", "/newsletter", "/admin/login"].map((path) => [
    `${path} has no serious or critical accessibility violations`,
    async (page) => {
      await page.goto(base + path);
      const { violations } = await new AxeBuilder({ page }).analyze();
      const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      assert(blocking.length === 0, blocking.map((v) => `${v.id} (${v.nodes.length})`).join(", "));
    },
  ]),
  ["a post page has no serious or critical accessibility violations", async (page) => {
    await page.goto(base + "/writing");
    const href = await page.locator("main a[href^='/writing/']").first().getAttribute("href");
    await page.goto(base + href);
    const { violations } = await new AxeBuilder({ page }).analyze();
    const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    assert(blocking.length === 0, blocking.map((v) => `${v.id} (${v.nodes.length})`).join(", "));
  }],
  ["high contrast and the readable font keep Home free of serious violations", async (page) => {
    await page.addInitScript(() => localStorage.setItem("comfortPrefs", JSON.stringify({ highContrast: true, readableFont: true })));
    await page.goto(base + "/");
    assert((await page.evaluate(() => document.documentElement.dataset.readable)) === "on", "readable font not applied");
    const { violations } = await new AxeBuilder({ page }).analyze();
    const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    assert(blocking.length === 0, blocking.map((v) => `${v.id} (${v.nodes.length})`).join(", "));
  }],
  ["the first Tab stop is the skip link and it jumps to the main content", async (page) => {
    await page.goto(base + "/");
    await page.keyboard.press("Tab");
    assert((await page.evaluate(() => document.activeElement?.className)).includes("k-skip"), "first focus is not the skip link");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement?.id === "main", null, { timeout: 5000 });
  }],
  ["focus moves to the page after a client-side navigation", async (page) => {
    await page.goto(base + "/");
    await page.locator("header a[href='/writing']").first().click();
    await page.waitForURL("**/writing");
    await page.waitForFunction(() => document.activeElement?.id === "main", null, { timeout: 5000 });
  }],
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const browser = await chromium.launch();
let failed = 0;
for (const [name, run] of checks) {
  const context = await browser.newContext();
  const page = await context.newPage();
  try {
    await run(page);
    console.log(`ok   ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}: ${error.message}`);
  }
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
