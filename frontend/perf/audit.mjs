/**
 * Speed audit: opens every main screen at both widths and reports how it loads, what it costs while nothing happens and
 * what it costs to scroll. A report, not a gate (`npm run perf` is the gate).
 *
 *   node perf/audit.mjs [--base URL] [--api URL] [--only home,post] [--widths 1440,390] [--festival christmas]
 *                       [--jobs 2] [--json FILE]
 *
 * Run it against a production build. A phone is measured with its processor slowed four times. What it looks for:
 * long tasks while loading, animations the compositor cannot run by itself (they need the main thread for every frame),
 * style and layout work while the page rests or scrolls, and how much memory the page's layers take.
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { enterAs, signIn } from "../parity/owner.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
const api = option("api", process.env.PARITY_API ?? "http://localhost:3001");
const festival = option("festival", "none");
const only = option("only", "").split(",").filter(Boolean);
const widths = option("widths", "1440,390").split(",").map(Number);
const PHONE_MAX = 820;
const PHONE_SLOWDOWN = 4;
const REST_MS = 2000;

const POST = "/writing/postgres-mvcc-dead-tuples-and-vacuum";
const SCREENS = [
  ["home", "/"],
  ["articles", "/writing"],
  ["post", POST],
  ["post-code", "/writing/a-ring-buffer-file-by-file"],
  ["series", "/series"],
  ["series-one", "/series/caching-algorithms-in-rust"],
  ["topics", "/topics"],
  ["wiki", "/wiki"],
  ["graph", "/graph"],
  ["discover", "/discover"],
  ["glossary", "/glossary"],
  ["status", "/status"],
  ["articles-owner", "/writing", true],
  ["library", "/admin", true],
  ["editor", "/admin/edit/lru-cache-arena-not-rc-refcell", true],
  ["analytics", "/admin/analytics", true],
  ["calendar", "/admin/calendar", true],
  ["assistant", "/admin/assistant", true],
  ["images", "/admin/images", true],
  ["health", "/admin/health", true],
  ["settings", "/admin/settings/appearance", true],
  ["settings-ai", "/admin/settings/ai", true],
].filter(([name]) => only.length === 0 || only.includes(name));

/** Paint, shift and long-task totals, kept from the first byte. */
const observe = () => {
  window.__perf = { lcp: 0, cls: 0, longest: 0, blocked: 0, shifts: [] };
  const watch = (type, take) => new PerformanceObserver((list) => list.getEntries().forEach(take)).observe({ type, buffered: true });
  watch("largest-contentful-paint", (entry) => (window.__perf.lcp = entry.startTime));
  watch("layout-shift", (entry) => {
    if (entry.hadRecentInput) return;
    window.__perf.cls += entry.value;
    for (const { node } of entry.sources ?? []) window.__perf.shifts.push(`${node?.nodeName?.toLowerCase()}.${node?.className?.baseVal ?? node?.className ?? ""} ${entry.value.toFixed(3)}`);
  });
  watch("longtask", (entry) => {
    window.__perf.longest = Math.max(window.__perf.longest, entry.duration);
    window.__perf.blocked += Math.max(0, entry.duration - 50);
  });
};

/** Animations running now that change something other than transform, opacity or filter, so each frame needs the main thread. */
const mainThreadAnimations = () => {
  const COMPOSITED = new Set(["transform", "opacity", "filter", "backdropFilter", "translate", "rotate", "scale", "offset", "easing", "composite", "computedOffset"]);
  const found = {};
  for (const animation of document.getAnimations()) {
    if (animation.playState !== "running" || animation.timeline !== document.timeline) continue;
    const properties = [...new Set((animation.effect?.getKeyframes() ?? []).flatMap(Object.keys))].filter((name) => !COMPOSITED.has(name));
    const target = animation.effect?.target;
    const box = target?.getBoundingClientRect();
    const kind = properties.length > 0 ? `main:${properties.join("+")}` : "gpu";
    const name = `${kind} ${animation.animationName ?? "script"} on ${target?.className?.baseVal ?? target?.className ?? target?.nodeName}${animation.effect?.pseudoElement ?? ""}${box && (box.bottom < 0 || box.top > innerHeight) ? " (off screen)" : ""}`;
    found[name] = (found[name] ?? 0) + 1;
  }
  return found;
};

const METRICS = ["ScriptDuration", "LayoutDuration", "RecalcStyleDuration", "TaskDuration", "LayoutCount", "RecalcStyleCount"];
const counters = async (cdp) => {
  const { metrics } = await cdp.send("Performance.getMetrics");
  return Object.fromEntries(metrics.filter(({ name }) => METRICS.includes(name)).map(({ name, value }) => [name, value]));
};
const since = (before, after) => ({
  busyMs: Math.round((after.TaskDuration - before.TaskDuration) * 1000),
  scriptMs: Math.round((after.ScriptDuration - before.ScriptDuration) * 1000),
  styleMs: Math.round((after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000),
  layoutMs: Math.round((after.LayoutDuration - before.LayoutDuration) * 1000),
  styles: after.RecalcStyleCount - before.RecalcStyleCount,
  layouts: after.LayoutCount - before.LayoutCount,
});

/** Scrolls the page, or the pane that scrolls in its place, at a reading hand's speed, and returns the frame times. */
const scrollDown = () =>
  new Promise((done) => {
    const biggest = [...document.querySelectorAll("*")]
      .filter((box) => box.scrollHeight > box.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(box).overflowY))
      .sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0];
    const pane = document.documentElement.scrollHeight > innerHeight + 200 ? document.scrollingElement : biggest;
    if (!pane) return done(null);
    const frames = [];
    const start = performance.now();
    let last = start;
    const step = (now) => {
      frames.push(now - last);
      last = now;
      pane.scrollTo({ top: (now - start) * 1.6, behavior: "instant" });
      if (now - start < 2000) requestAnimationFrame(step);
      else done({ frames: frames.length, worst: Math.round(Math.max(...frames)), late: frames.filter((ms) => ms > 25).length });
    };
    requestAnimationFrame(step);
  });

async function measure(browser, [name, path, asOwner], width, owner) {
  const phone = width <= PHONE_MAX;
  const context = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, deviceScaleFactor: phone ? 3 : 1, hasTouch: phone, isMobile: phone });
  if (asOwner) await enterAs(context, owner, base);
  await context.addInitScript((day) => {
    try { sessionStorage.setItem("festivalPreview", day); } catch { /* a page without storage */ }
  }, festival);
  await context.addInitScript(observe);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  if (phone) await cdp.send("Emulation.setCPUThrottlingRate", { rate: PHONE_SLOWDOWN });
  let layers = [];
  cdp.on("LayerTree.layerTreeDidChange", (event) => (layers = event.layers ?? layers));
  const bytes = { script: 0, stylesheet: 0, document: 0, font: 0, image: 0, fetch: 0 };
  let apiCalls = 0;
  page.on("requestfinished", async (request) => {
    const type = request.resourceType();
    if (request.url().includes("/api/")) apiCalls += 1;
    const sizes = await request.sizes().catch(() => null);
    if (sizes && type in bytes) bytes[type] += sizes.responseBodySize;
  });

  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForLoadState("networkidle", { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(800);
  const load = await page.evaluate(() => {
    const [nav] = performance.getEntriesByType("navigation");
    const paint = performance.getEntriesByName("first-contentful-paint")[0];
    return {
      ttfb: Math.round(nav.responseStart), fcp: Math.round(paint?.startTime ?? 0), lcp: Math.round(window.__perf.lcp), cls: Number(window.__perf.cls.toFixed(3)),
      longest: Math.round(window.__perf.longest), blocked: Math.round(window.__perf.blocked), nodes: document.getElementsByTagName("*").length, shifts: window.__perf.shifts,
    };
  });
  await cdp.send("LayerTree.enable");
  await page.waitForTimeout(300);
  await cdp.send("LayerTree.disable");

  const beforeRest = await counters(cdp);
  await page.waitForTimeout(REST_MS);
  const rest = since(beforeRest, await counters(cdp));
  const animations = await page.evaluate(mainThreadAnimations);

  const beforeScroll = await counters(cdp);
  const frames = await page.evaluate(scrollDown);
  const scroll = { ...frames, ...since(beforeScroll, await counters(cdp)) };
  await context.close();

  const drawn = layers.filter((layer) => layer.drawsContent);
  const layerMb = drawn.reduce((sum, layer) => sum + layer.width * layer.height * 4 * (phone ? 9 : 1), 0) / 1024 / 1024;
  const kb = Object.fromEntries(Object.entries(bytes).map(([type, size]) => [type, Math.round(size / 1024)]));
  return { name, width, load, kb, apiCalls, rest, scroll, layers: drawn.length, layerMb: Math.round(layerMb), animations };
}

const owner = SCREENS.some(([, , asOwner]) => asOwner) ? await signIn(api, process.env.PARITY_PASSPHRASE ?? process.env.ADMIN_PASSWORD) : null;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const queue = widths.flatMap((width) => SCREENS.map((screen) => [screen, width]));
const results = [];
const column = (value, size) => String(value).padStart(size);
console.log("screen             width   ttfb    fcp    lcp   cls  long block | js KB css KB html  api nodes | rest busy/style/layouts | scroll late worst style layout | layers MB");
await Promise.all(
  Array.from({ length: Number(option("jobs", "1")) }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [screen, width] = next;
      const row = await measure(browser, screen, width, owner).catch((error) => ({ name: screen[0], width, error: String(error).split("\n")[0] }));
      results.push(row);
      if (row.error) {
        console.log(`${row.name.padEnd(18)} ${width}  ${row.error}`);
        continue;
      }
      const { load, kb, rest, scroll } = row;
      console.log(
        row.name.padEnd(18), column(width, 5), column(load.ttfb, 6), column(load.fcp, 6), column(load.lcp, 6), column(load.cls, 5), column(load.longest, 5), column(load.blocked, 5),
        "|", column(kb.script, 5), column(kb.stylesheet, 6), column(kb.document, 4), column(row.apiCalls, 4), column(load.nodes, 5),
        "|", column(rest.busyMs, 9), column(rest.styles, 5), column(rest.layouts, 7), "|", column(scroll.late ?? "-", 11), column(scroll.worst ?? "-", 5), column(scroll.styleMs, 5), column(scroll.layoutMs, 6),
        "|", column(row.layers, 6), column(row.layerMb, 3),
      );
    }
  }),
);
await browser.close();
const file = option("json", null);
if (file) writeFileSync(file, JSON.stringify(results, null, 1));
