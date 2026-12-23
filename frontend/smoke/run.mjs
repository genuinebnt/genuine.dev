/**
 * Browser smoke test against a running site: the pages load, the shared chrome works, and the
 * reader's comfort settings stick across a reload.
 *
 *   node smoke/run.mjs [--base http://localhost:3107] [--only <text in a check's name>]
 *
 * Needs the site and API running (CI starts them for the parity job). Prints one line per check
 * and exits 1 if any fails.
 */
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { plainSite } from "../parity/plainSite.mjs";

const baseFlag = process.argv.indexOf("--base");
const base = baseFlag > 0 ? process.argv[baseFlag + 1] : "http://localhost:3107";

/**
 * Smallest touch target in CSS pixels. Buttons and fields get Apple's 44; links, which sit in lists and rows with
 * gaps between them, get 32 (WCAG 2.5.8 asks 24 and the boards draw rows about 32 high); links in running text are exempt.
 */
const MIN_TAP = 44;
const MIN_LINK_TAP = 32;
/** A seeded post with both kinds of table, the markdown one and `:::matrix`. */
const TABLES_POST = "/writing/cache-lines-and-false-sharing";
const PHONE = { width: 390, height: 844 };
const PHONE_PAGES = ["/", "/writing", "/series", "/wiki", "/topics", "/discover", "/graph", "/status", "/newsletter", "/glossary", "/guestbook", "/til", "/changelog", "/feeds", "/admin/login"];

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
    await repeatUntil(() => page.keyboard.press("Control+k"), page.getByRole("dialog", { name: "Search" }));
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Search" }).waitFor({ state: "detached", timeout: 5000 });
  }],
  ["the search palette at 390px closes from its own button, with no keyboard", async (page) => {
    await page.goto(base + "/");
    const dialog = page.getByRole("dialog", { name: "Search" });
    await repeatUntil(() => page.locator("header").getByRole("button", { name: /search/i }).tap(), dialog);
    const box = await dialog.getByRole("button", { name: "Close search" }).boundingBox();
    assert(box && box.width >= 44 && box.height >= 44, `close button is ${box?.width}x${box?.height}, under the 44px touch target`);
    await dialog.getByRole("button", { name: "Close search" }).tap();
    await dialog.waitFor({ state: "detached", timeout: 5000 });
  }],
  ["the graph at 390px fills the page width and keeps its controls inside the canvas", async (page) => {
    await page.goto(base + "/graph");
    const canvas = page.locator(".gr-wrap");
    await canvas.waitFor({ timeout: 10000 });
    const frame = await canvas.boundingBox();
    assert(frame && frame.width >= PHONE.width - 40, `the graph canvas is ${frame?.width}px wide on a ${PHONE.width}px screen`);
    const controls = await page.locator(".gr-ctl").boundingBox();
    assert(controls && controls.x >= frame.x && controls.x + controls.width <= frame.x + frame.width, "the zoom controls spill out of the canvas");
    const buttons = await page.locator(".gr-ctl button").evaluateAll((all) => all.map((b) => b.getBoundingClientRect().right));
    assert(buttons.every((right) => right <= controls.x + controls.width), "a zoom control sits outside its pill");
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
  ...["/", "/writing", "/wiki", "/til", "/changelog", "/glossary", "/guestbook", "/feeds", "/topics", "/discover", "/graph", "/status", "/newsletter", "/admin/login"].map((path) => [
    `${path} has no serious or critical accessibility violations`,
    async (page) => {
      await page.goto(base + path);
      await assertNoSeriousViolations(page);
    },
  ]),
  ["wheeling over a code block scrolls the page", async (page) => {
    await page.goto(base + "/writing");
    const hrefs = await page.locator("main a[href^='/writing/']").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
    for (const href of [...new Set(hrefs)].slice(0, 12)) {
      await page.goto(base + href);
      const block = page.locator("main pre").first();
      if ((await block.count()) === 0) continue;
      await block.scrollIntoViewIfNeeded();
      const box = await block.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 20));
      const before = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, 300);
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => window.scrollY);
      assert(after > before, `page did not scroll with the pointer over a code block (${before} -> ${after})`);
      return;
    }
    throw new Error("no post with a code block to wheel over");
  }],
  ["a post page has no serious or critical accessibility violations", async (page) => {
    await page.goto(base + "/writing");
    const href = await page.locator("main a[href^='/writing/']").first().getAttribute("href");
    await page.goto(base + href);
    await assertNoSeriousViolations(page);
  }],
  ["high contrast and the readable font keep Home free of serious violations", async (page) => {
    await page.addInitScript(() => localStorage.setItem("comfortPrefs", JSON.stringify({ highContrast: true, readableFont: true })));
    await page.goto(base + "/");
    assert((await page.evaluate(() => document.documentElement.dataset.readable)) === "on", "readable font not applied");
    await assertNoSeriousViolations(page);
  }],
  ["the first Tab stop is the skip link and it jumps to the main content", async (page) => {
    await page.goto(base + "/");
    await page.keyboard.press("Tab");
    assert((await page.evaluate(() => document.activeElement?.className)).includes("k-skip"), "first focus is not the skip link");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement?.id === "main", null, { timeout: 5000 });
  }],
  ["a post at 390px keeps text-size-adjust off, code, tables and chips at their styled size, and the floats clear of each other", async (page) => {
    const response = await page.goto(base + TABLES_POST);
    assert(response?.ok(), `${TABLES_POST} did not answer 2xx`);
    // The article streams in behind its skeleton, on a slow machine after `load`.
    await page.locator(".px-body").waitFor({ state: "visible" });
    const measured = await page.evaluate(async () => {
      const rect = (selector) => document.querySelector(selector)?.getBoundingClientRect() ?? null;
      const code = document.querySelector(".cb pre");
      // iOS Safari reads only the prefixed property, and Chromium's computed style can't show whether the build kept
      // it (the CSS compiler once stripped it while the unprefixed one stayed), so read the shipped stylesheets. Only the site's
      // own: its script rule lets a page load the font host's stylesheet, not fetch it.
      const sheets = await Promise.all([...document.querySelectorAll("link[rel='stylesheet']")].filter((link) => link.href.startsWith(location.origin)).map((link) => fetch(link.href).then((r) => r.text())));
      return {
        webkitSizeAdjust: sheets.some((css) => /-webkit-text-size-adjust:\s*100%/.test(css)),
        codeSize: code ? parseFloat(getComputedStyle(code).fontSize) : null,
        codeSizes: [...new Set([...document.querySelectorAll(".cb pre")].map((block) => parseFloat(getComputedStyle(block).fontSize)))],
        browserMonospace: [...document.querySelectorAll("code, pre")].filter((element) => getComputedStyle(element).fontFamily === "monospace").length,
        fab: rect(".rdl-fab"),
        bar: rect(".pbar:not(.away)"),
        viewportHeight: window.innerHeight,
        tables: document.querySelectorAll(".px-body table").length,
        unframedTables: document.querySelectorAll(".px-body table:not(:is(.tbl-x, .comm-matrix-wrap) > table)").length,
        tableTextSize: document.querySelector(".px-body td") ? parseFloat(getComputedStyle(document.querySelector(".px-body td")).fontSize) : null,
        splitChips: [...document.querySelectorAll(".px-body td code")].filter((chip) => chip.getClientRects().length > 1).length,
      };
    });
    assert(measured.webkitSizeAdjust, "no stylesheet ships -webkit-text-size-adjust: 100%, so iOS Safari inflates long code lines");
    if (measured.codeSize !== null) assert(measured.codeSize <= 13.5, `code font-size ${measured.codeSize}px, the board draws 13.5px`);
    assert(measured.browserMonospace === 0, `${measured.browserMonospace} code element(s) drawn in the browser's own monospace instead of the site's code font`);
    assert(measured.codeSizes.length <= 1, `code blocks draw at ${measured.codeSizes.join(", ")}px, they share one size`);
    assert(measured.tables > 0, "no tables on the post that is there to check them");
    assert(measured.unframedTables === 0, `${measured.unframedTables} table(s) not inside the .tbl-x or .comm-matrix-wrap frame, so WebKit draws a double border`);
    if (measured.tableTextSize !== null) assert(measured.tableTextSize <= 14, `table text ${measured.tableTextSize}px, the board draws 14px`);
    assert(measured.splitChips === 0, `${measured.splitChips} inline code chip(s) in tables wrap across lines`);
    for (const [name, box] of [["contents pill", measured.fab], ["next-part bar", measured.bar]]) {
      if (box) assert(measured.viewportHeight - box.bottom >= 16 - 0.5, `${name} sits ${measured.viewportHeight - box.bottom}px from the bottom, under the browser toolbar`);
    }
    if (measured.fab && measured.bar) assert(measured.bar.left >= measured.fab.right, "next-part bar overlaps the contents pill");
  }],
  ["the reading panel keeps every row inside itself, and the pill can be dragged anywhere and put back", async (page) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(base + "/writing");
    await page.goto(base + (await page.locator("main a[href^='/writing/']").first().getAttribute("href")));
    await page.evaluate(() => localStorage.removeItem("genuine:companion.place"));
    await page.reload();
    const fab = page.locator(".rdl-fab");
    await fab.click();
    await page.locator(".rdl-bar [aria-label='Reading settings']").click();
    const slider = page.locator(".rdl-panel [role='slider']");
    const track = await slider.locator("i").boundingBox();
    assert(track && track.height >= 3 && track.width > 100, `the size slider has no visible track (${JSON.stringify(track)})`);
    const crossing = await page.evaluate(() => {
      const panel = document.querySelector(".rdl-panel").getBoundingClientRect();
      return [...document.querySelectorAll(".rdl-panel > *")].filter((row) => row.getBoundingClientRect().right > panel.right + 0.5).length;
    });
    assert(crossing === 0, `${crossing} row(s) of the reading panel run past its right edge`);
    const home = await fab.boundingBox();
    await page.mouse.move(home.x + 27, home.y + 27);
    await page.mouse.down();
    await page.mouse.move(640, 260, { steps: 6 });
    await page.mouse.up();
    const moved = await fab.boundingBox();
    assert(Math.abs(moved.x + 27 - 640) < 3 && Math.abs(moved.y + 27 - 260) < 3, `the pill did not follow the pointer (${JSON.stringify(moved)})`);
    const panel = await page.locator(".rdl-panel").boundingBox();
    assert(panel.y >= 0 && panel.y + panel.height <= 800 && panel.x >= 0 && panel.x + panel.width <= 1280, "the panel opened outside the viewport after the move");
    await fab.focus();
    await page.keyboard.press("Home");
    await page.waitForFunction(() => document.querySelector(".rdl-fab").getBoundingClientRect().top > 600, null, { timeout: 3000 });
  }],
  ...PHONE_PAGES.map((path) => [
    `${path} does not scroll sideways at ${PHONE.width}px`,
    async (page) => {
      await page.goto(base + path, { waitUntil: "networkidle" });
      const { overflow, wide } = await horizontalOverflow(page);
      assert(overflow <= 1, `${overflow}px too wide: ${wide.join(", ")}`);
    },
  ]),
  ...PHONE_PAGES.map((path) => [
    `${path} has touch targets of at least ${MIN_TAP}px (${MIN_LINK_TAP}px for links) at ${PHONE.width}px`,
    async (page) => {
      await page.goto(base + path, { waitUntil: "networkidle" });
      const small = await smallTapTargets(page, MIN_TAP, MIN_LINK_TAP);
      assert(small.length === 0, small.join("; "));
    },
  ]),
  ...PHONE_PAGES.map((path) => [
    `${path} shows its labels and initials, not blank shapes, at ${PHONE.width}px`,
    async (page) => {
      await page.goto(base + path, { waitUntil: "networkidle" });
      const broken = await blankLabels(page);
      assert(broken.length === 0, broken.join("; "));
    },
  ]),
  ["focus moves to the page after a client-side navigation", async (page) => {
    await page.goto(base + "/");
    await page.locator("header a[href='/writing']").first().click();
    await page.waitForURL("**/writing");
    await page.waitForFunction(() => document.activeElement?.id === "main", null, { timeout: 5000 });
  }],
];

/** Does what a reader does: the header is on screen before the page's script is, and a tap or key that came too early is made again. */
async function repeatUntil(act, shown) {
  for (let left = 5; left > 0; left--) {
    await act();
    try {
      return await shown.waitFor({ timeout: 2000 });
    } catch (error) {
      if (left === 1) throw error;
    }
  }
}

/**
 * Finds labels that a touch-only rule has blanked: an avatar whose initials are gone, or a topic link
 * whose own text is covered by a shape painted over it (the hit-area pseudo-element once replaced the
 * topic dot with a coloured blob and the initials with nothing).
 */
async function blankLabels(page) {
  return page.evaluate(() => {
    const problems = [];
    for (const avatar of document.querySelectorAll(".k-av[data-initials]")) {
      if (getComputedStyle(avatar, "::before").content === "none" || getComputedStyle(avatar, "::before").content === '""')
        problems.push(`avatar "${avatar.dataset.initials}" lost its initials`);
    }
    for (const link of document.querySelectorAll("a.k-tp")) {
      const box = link.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const dot = getComputedStyle(link, "::before");
      if (parseFloat(dot.width) > 12) problems.push(`topic "${link.textContent}" has a ${dot.width}-wide dot over its name`);
    }
    return problems;
  });
}

/** Reports content wider than the viewport, naming the widest offenders so the fix is findable. */
async function horizontalOverflow(page) {
  return page.evaluate(() => {
    const viewport = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll("body *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.right <= viewport + 1) return false;
        // A scroller clips what it holds; only the scroller's own box matters.
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX;
          if (o !== "visible") return false;
        }
        return true;
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/)[0] : ""}`);
    return { overflow: document.documentElement.scrollWidth - viewport, wide };
  });
}

/** Buttons and standalone links smaller than the minimum touch target; inline text links are not counted. */
async function smallTapTargets(page, min, linkMin) {
  return page.evaluate(([limit, linkLimit]) => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !el.closest("[hidden],[aria-hidden='true'],[inert]");
    };
    const ownText = (node) => [...node.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    const inline = (el) => el.tagName === "A" && getComputedStyle(el).display === "inline" && ownText(el.parentElement).length > 0;
    // The kit gives small controls an invisible hit area (a positioned ::before/::after), so the target is the larger of the two.
    const tapSize = (el) => {
      const r = el.getBoundingClientRect();
      let [w, h] = [r.width, r.height];
      for (const pseudo of ["::before", "::after"]) {
        const s = getComputedStyle(el, pseudo);
        if (s.position !== "absolute" || s.content === "none") continue;
        w = Math.max(w, parseFloat(s.width) || 0);
        h = Math.max(h, parseFloat(s.height) || 0);
      }
      return [w, h];
    };
    return [...document.querySelectorAll("a[href], button, [role='button'], summary, input:not([type='hidden']), select")]
      .filter((el) => visible(el) && !inline(el) && !el.classList.contains("k-skip"))
      .filter((el) => {
        return Math.round(Math.min(...tapSize(el))) < (el.tagName === "A" ? linkLimit : limit);
      })
      .slice(0, 8)
      .map((el) => {
        const [w, h] = tapSize(el);
        const parent = el.parentElement?.className && typeof el.parentElement.className === "string" ? ` in .${el.parentElement.className.trim().split(/\s+/)[0]}` : "";
        return `${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/)[0] : ""} ${Math.round(w)}x${Math.round(h)}${parent} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 24)}"`;
      });
  }, [min, linkMin]);
}

/**
 * Runs axe once the entrance animations have finished: colours measured mid-fade read as low
 * contrast, which would flag a page that is fine at rest.
 */
async function assertNoSeriousViolations(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(800);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const blocking = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  assert(
    blocking.length === 0,
    blocking.map((v) => `${v.id} (${v.nodes.length}: ${v.nodes[0].target.join(" ")})`).join(", "),
  );
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const onlyFlag = process.argv.indexOf("--only");
const only = onlyFlag > 0 ? process.argv[onlyFlag + 1] : "";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? process.env.PARITY_CHROMIUM });
let failed = 0;
for (const [name, run, severity] of checks) {
  if (only && !name.includes(only)) continue;
  // Phone checks run as a touch phone so `(pointer: coarse)` rules, such as the invisible hit areas, apply.
  const phone = name.includes("390px");
  const context = await browser.newContext(phone ? { viewport: PHONE, hasTouch: true, isMobile: true } : {});
  await plainSite(context);
  const page = await context.newPage();
  try {
    await run(page);
    console.log(`ok   ${name}`);
  } catch (error) {
    // Advisory checks report what still needs work (the boards' own control sizes) without blocking the merge.
    if (severity === "advisory") console.log(`warn ${name}: ${error.message}`);
    else {
      failed++;
      console.log(`FAIL ${name}: ${error.message}`);
    }
  }
  await context.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
