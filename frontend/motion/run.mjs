/**
 * Motion test (M173): plays each motion at 60 and 120 Hz on a clock the test owns and checks that the two agree.
 *
 *   node motion/run.mjs            (or `npm run motion`; CHROMIUM_PATH picks a browser)
 *
 * It needs no server: the specimen page is the site's compiled stylesheet plus one script-driven component (CountUp).
 * Time is virtual. `requestAnimationFrame` and `performance.now` step by one frame of the display's rate, and every CSS
 * animation is paused and seeked to the same virtual time, so a motion that secretly counted frames (and so ran twice
 * as fast at 120 Hz) fails here. Checks, each at 60 and 120 Hz:
 *   1. Durations and delays equal the motion tokens (`lib/motionTokens.ts`), also at "Slow motion ×5" and under Reduce motion.
 *   2. The state after the motion ends is identical at both rates.
 *   3. The state 100 ms in (a frame boundary at both rates) is identical at both rates.
 *   4. The count-up ends within one frame of its 900 ms and shows its target.
 * Exits 1 on any failure.
 */
import { chromium } from "playwright";
import { build } from "vite";
import * as sass from "sass";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const RATES = [60, 120];
const SAMPLE_MS = 100;
const COUNT_UP_MS = 900;
const COUNT_UP_TARGET = 1200;

// The numbers the stylesheet must honour. Read from the one TS export the components share, so a drifting
// stylesheet is caught here and a drifting export is caught by lib/motionTokens.test.ts.
const tokensSource = readFileSync(join(root, "lib/motionTokens.ts"), "utf8");
const numberOf = (pattern) => Number(tokensSource.match(pattern)?.[1]);
const SLOW_MS = numberOf(/slow:\s*(\d+)/);
const STAGGER_STEP_MS = numberOf(/STAGGER_STEP_MS = (\d+)/);
const STAGGER_LIMIT = numberOf(/STAGGER_LIMIT = (\d+)/);
const CHECK_DRAW_MS = 240;

const css = ["globals", "owner"].map((sheet) =>
  sass.compile(join(root, `styles/${sheet}.scss`), { quietDeps: true, silenceDeprecations: ["import", "global-builtin", "mixed-decls"] }).css).join("\n");

async function bundleSpecimens() {
  const outDir = mkdtempSync(join(tmpdir(), "motion-"));
  await build({
    configFile: false,
    root,
    logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"' },
    oxc: { jsx: { runtime: "automatic" } },
    esbuild: { jsx: "automatic" },
    build: {
      outDir,
      lib: { entry: join(here, "specimens.entry.tsx"), formats: ["iife"], name: "specimens", fileName: () => "specimens.js" },
      minify: false,
    },
  });
  return readFileSync(join(outDir, "specimens.js"), "utf8");
}

/** One frame clock per page: `__step()` moves time on by one display frame and runs the callbacks asked for before it. */
const frameClock = (hz) => `
  (() => {
    const frameMs = 1000 / ${hz};
    let now = 0, nextId = 1;
    const queue = new Map();
    performance.now = () => now;
    window.requestAnimationFrame = (cb) => { const id = nextId++; queue.set(id, cb); return id; };
    window.cancelAnimationFrame = (id) => { queue.delete(id); };
    window.__now = () => now;
    window.__step = () => {
      now += frameMs;
      const due = [...queue]; queue.clear();
      for (const [, cb] of due) cb(now);
    };
  })();
`;

const SPECIMENS = `
  <div class="nav-line done" id="line"></div>
  <ul class="k-stag" id="stag">${Array.from({ length: 12 }, (_, i) => `<li style="--i:${i}">Item ${i}</li>`).join("")}</ul>
  <div class="k-bump" id="bump">3</div>
  <svg class="k-chk" id="chk" width="16" height="16" viewBox="0 0 16 16"><path d="M3 8l3.5 3.5L13 5" fill="none" stroke="currentColor" stroke-width="2"/></svg>
  <b id="countup"></b>
`;

/** What each CSS specimen must do: the name, the element, and the timing the tokens promise (before `--motion-scale`). */
const CSS_MOTIONS = [
  { name: "loading line leaving", selector: "#line", property: "opacity", duration: SLOW_MS, delay: 0 },
  { name: "stagger item 0", selector: "#stag li:nth-child(1)", property: "opacity", duration: SLOW_MS, delay: 0 },
  { name: "stagger item 3", selector: "#stag li:nth-child(4)", property: "opacity", duration: SLOW_MS, delay: 3 * STAGGER_STEP_MS },
  { name: "stagger item 11 (past the limit)", selector: "#stag li:nth-child(12)", property: "opacity", duration: SLOW_MS, delay: STAGGER_LIMIT * STAGGER_STEP_MS },
  { name: "bump", selector: "#bump", property: "transform", duration: SLOW_MS, delay: 0 },
  { name: "check draw", selector: "#chk path", property: "stroke-dashoffset", duration: CHECK_DRAW_MS, delay: 0 },
];

/** Runs inside the page: pauses every animation, then seeks all of them to `ms` and reads what each one shows. */
async function inPage(page, motions, scale) {
  return page.evaluate(
    async ({ motions, sampleMs, scale }) => {
      const animations = document.getAnimations();
      for (const animation of animations) animation.pause();
      const read = (selector, property) => getComputedStyle(document.querySelector(selector)).getPropertyValue(property).trim();
      const seek = (ms) => { for (const animation of animations) animation.currentTime = ms; };
      const timing = {};
      for (const motion of motions) {
        const own = animations.find((animation) => animation.effect.target === document.querySelector(motion.selector));
        const { duration, delay, endTime } = own ? own.effect.getComputedTiming() : { duration: null, delay: null, endTime: null };
        timing[motion.name] = { duration, delay, endTime };
      }
      const longest = Math.max(...Object.values(timing).map((entry) => entry.endTime ?? 0));
      seek(sampleMs * scale);
      const atSample = Object.fromEntries(motions.map((motion) => [motion.name, read(motion.selector, motion.property)]));
      seek(longest + 1);
      const atEnd = Object.fromEntries(motions.map((motion) => [motion.name, read(motion.selector, motion.property)]));
      return { timing, atSample, atEnd };
    },
    { motions, sampleMs: SAMPLE_MS, scale },
  );
}

/** Steps the frame clock until the count-up stops changing for a quarter second, logging what it showed at the sample time. */
async function playCountUp(page, hz) {
  return page.evaluate(
    async ({ hz, sampleMs, target }) => {
      const frameMs = 1000 / hz;
      const host = document.getElementById("countup");
      const settle = () => new Promise((done) => setTimeout(done, 3));
      await settle();
      const startedAt = window.__now();
      let atSample = null;
      let reachedAt = null;
      for (let frame = 0; frame < hz * 2; frame++) {
        window.__step();
        await settle();
        const elapsed = window.__now() - startedAt;
        if (atSample === null && elapsed >= sampleMs - 1e-6) atSample = host.textContent;
        if (reachedAt === null && Number(host.textContent) === target) reachedAt = elapsed;
      }
      return { atSample, reachedAt, frameMs, final: host.textContent };
    },
    { hz, sampleMs: SAMPLE_MS, target: COUNT_UP_TARGET },
  );
}

const failures = [];
const fail = (message) => failures.push(message);
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

async function runAt(browser, hz, specimensScript, options) {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 }, reducedMotion: options.reduce ? "reduce" : "no-preference" });
  const page = await context.newPage();
  const attributes = options.reduce ? ' data-motion="reduce"' : "";
  await page.setContent(`<!doctype html><html${attributes} style="--motion-scale:${options.scale}"><head><style>${css}</style></head><body>${SPECIMENS}</body></html>`);
  await page.evaluate(frameClock(hz));
  const result = await inPage(page, CSS_MOTIONS, options.scale);
  let countUp = null;
  if (options.countUp) {
    await page.addScriptTag({ content: specimensScript });
    countUp = await playCountUp(page, hz);
  }
  await context.close();
  return { ...result, countUp };
}

async function main() {
  const specimensScript = await bundleSpecimens();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const byRate = {};
    for (const hz of RATES) byRate[hz] = await runAt(browser, hz, specimensScript, { scale: 1, countUp: true });

    for (const hz of RATES) {
      for (const motion of CSS_MOTIONS) {
        const timing = byRate[hz].timing[motion.name];
        if (!near(timing.duration, motion.duration, 0.01)) fail(`${hz} Hz · ${motion.name}: lasts ${timing.duration} ms, the tokens say ${motion.duration} ms`);
        if (!near(timing.delay, motion.delay, 0.01)) fail(`${hz} Hz · ${motion.name}: starts after ${timing.delay} ms, the tokens say ${motion.delay} ms`);
      }
      const { reachedAt, frameMs, final } = byRate[hz].countUp;
      if (final !== String(COUNT_UP_TARGET)) fail(`${hz} Hz · count-up: ends on ${final}, not ${COUNT_UP_TARGET}`);
      // Rounding lands on the target a little before the 900 ms curve ends, never after it.
      if (reachedAt === null || reachedAt > COUNT_UP_MS + frameMs) fail(`${hz} Hz · count-up: reached its value after ${reachedAt} ms, the curve ends at ${COUNT_UP_MS} ms`);
    }

    const [slow, fast] = RATES;
    for (const motion of CSS_MOTIONS) {
      if (byRate[slow].atEnd[motion.name] !== byRate[fast].atEnd[motion.name]) fail(`${motion.name}: ends differently at ${slow} Hz (${byRate[slow].atEnd[motion.name]}) and ${fast} Hz (${byRate[fast].atEnd[motion.name]})`);
      if (byRate[slow].atSample[motion.name] !== byRate[fast].atSample[motion.name]) fail(`${motion.name}: ${SAMPLE_MS} ms in it differs between ${slow} Hz and ${fast} Hz`);
    }
    if (!near(byRate[slow].countUp.reachedAt, byRate[fast].countUp.reachedAt, 1000 / slow)) fail(`count-up: reaches its value after ${byRate[slow].countUp.reachedAt} ms at ${slow} Hz but ${byRate[fast].countUp.reachedAt} ms at ${fast} Hz`);
    if (byRate[slow].countUp.atSample !== byRate[fast].countUp.atSample) fail(`count-up: shows ${byRate[slow].countUp.atSample} at ${SAMPLE_MS} ms at ${slow} Hz but ${byRate[fast].countUp.atSample} at ${fast} Hz`);

    const slowMotion = await runAt(browser, 60, specimensScript, { scale: 5 });
    for (const motion of CSS_MOTIONS) {
      const timing = slowMotion.timing[motion.name];
      if (!near(timing.duration, motion.duration * 5, 0.01)) fail(`Slow motion ×5 · ${motion.name}: lasts ${timing.duration} ms, expected ${motion.duration * 5} ms`);
      if (!near(timing.delay, motion.delay * 5, 0.01)) fail(`Slow motion ×5 · ${motion.name}: starts after ${timing.delay} ms, expected ${motion.delay * 5} ms`);
    }

    const reduced = await runAt(browser, 60, specimensScript, { scale: 1, reduce: true });
    for (const motion of CSS_MOTIONS) {
      const timing = reduced.timing[motion.name];
      if (timing.duration > 1) fail(`Reduce motion · ${motion.name}: still lasts ${timing.duration} ms`);
    }

    const checked = CSS_MOTIONS.length + 1;
    console.log(`${checked} motions at ${RATES.join(" and ")} Hz, plus Slow motion ×5 and Reduce motion: ${failures.length === 0 ? "all agree" : `${failures.length} differences`}`);
  } finally {
    await browser.close();
  }
  for (const message of failures) console.error(`FAIL ${message}`);
  process.exit(failures.length === 0 ? 0 : 1);
}

await main();
