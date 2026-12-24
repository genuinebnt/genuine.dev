/** What the layout check and the click-through check share: signing in, opening a screen, waiting for it, judging it. */
import { enterAs, signIn } from "../owner.mjs";
import { plainSite } from "../plainSite.mjs";
import { detectInPage, TAP_TARGET_PX, TOUCH_MAX_WIDTH } from "./detectors.mjs";

const args = process.argv.slice(2);
export const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
};
export const base = option("base", process.env.PARITY_BASE ?? "http://localhost:3107");
/** Opens every page as a reader who picked this font (serif, mono, clear) sees it; the letters of each take another room. */
const font = option("font", "");
export const api = option("api", process.env.PARITY_API ?? "http://localhost:3001");

/**
 * The detectors exact enough to block on. The others (almost-aligned stacks, loose gaps, tap targets, …) stay in the
 * review report, where a person weighs them.
 */
const GATED = new Set(["horizontal-overflow", "outside-viewport", "clipped-text", "overlap", "spills-box", "cut-off", "wrapped-row", "highlight-mismatch", "crammed", "touching", "sticky-collision"]);
/** A layered box over another (a badge, a floating bar) is allowed to overlap, so those stay warnings. */
const blocks = (finding) => GATED.has(finding.detector) && (finding.severity === "error" || finding.detector === "clipped-text");

export async function login() {
  const owner = await signIn(api, process.env.PARITY_PASSPHRASE ?? process.env.ADMIN_PASSWORD);
  if (!owner) throw new Error("could not sign in: set PARITY_PASSPHRASE to the admin passphrase (the sandbox's env does)");
  return owner;
}

/**
 * A page of its own for one screen at one width, signed in when `owner` is given. `blocked` collects what the page's own content policy refuses,
 * `wrongMode` the dark pictures (`…-dark.webp`) that a page shown in light asked for: someone who reads in light saw them flash by.
 */
export async function openPage(browser, screen, width, owner, reducedMotion = "reduce") {
  const phone = width <= TOUCH_MAX_WIDTH;
  const context = await browser.newContext({ viewport: { width, height: phone ? 844 : 800 }, reducedMotion, hasTouch: phone, isMobile: phone });
  await plainSite(context);
  if (owner) await enterAs(context, owner, base);
  await context.addInitScript((storage) => {
    localStorage.setItem("folio-mode", "light");
    for (const [key, value] of Object.entries(storage)) localStorage.setItem(key, value);
  }, { ...(font && { readingPrefs: JSON.stringify({ fontFamily: font }) }), ...screen.storage });
  for (const [path, body] of Object.entries(screen.mock ?? {})) await context.route(`**${path}`, (route) => route.fulfill({ json: typeof body === "function" ? body(route.request().postDataJSON()) : body }));
  const blocked = new Set();
  await context.exposeBinding("reportBlocked", (_source, what) => blocked.add(what));
  await context.addInitScript(() => addEventListener("securitypolicyviolation", (event) => window.reportBlocked(`${event.effectiveDirective} ${event.blockedURI} ${event.sourceFile ?? ""}:${event.lineNumber}`)));
  const wrongMode = new Set();
  context.on("request", (request) => /-dark\.\w+$/.test(new URL(request.url()).pathname) && wrongMode.add(new URL(request.url()).pathname));
  const page = await context.newPage();
  // Layout is judged here, not speed: four pages at once on a CI machine without a graphics card can take over 15 s to open one.
  page.setDefaultTimeout(40_000);
  return { context, page, blocked, wrongMode };
}

/** What the content policy refused, said as an error; an empty string when nothing was. */
export const refusals = (blocked) => (blocked.size ? `the page's own content policy (lib/contentPolicy.ts) blocked ${[...blocked].join(", ")}` : "");

/** Loads a route. A page that is on its way somewhere else, or a busy machine, gets one more try. */
async function open(page, route) {
  const load = () => page.goto(base + route, { waitUntil: "load" });
  return load().catch(async () => {
    await page.waitForLoadState("load").catch(() => {});
    return load();
  });
}

/** Loads a screen and waits until it can be measured. */
export async function visit(page, { route, status = 200 }) {
  const response = await open(page, route);
  if (response?.status() !== status) throw new Error(`${route} answered ${response?.status()}`);
  await settle(page);
}

/** Loads a screen that has been measured before: its fonts and code are cached, so only its data has to arrive. */
export async function revisit(page, route) {
  await open(page, route);
  await quiet(page, 400, 4000);
}

/** Waits until the page has stopped changing enough to measure: fonts, requests, lazy blocks and entrances. */
export async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => {});
  await quiet(page, 500, 8000);
  await page.evaluate(() => document.fonts.ready);
}

/** Data that arrives late redraws the page: waits for `still` ms with no change and no skeleton, `limit` at most. */
export const quiet = (page, still, limit) =>
  page.evaluate(
    ([stillMs, limitMs]) =>
      new Promise((done) => {
        const finish = () => {
          observer.disconnect();
          done();
        };
        const check = () => (document.querySelector("main [aria-busy=true], .k-sk-live") ? restart() : finish());
        let timer;
        const restart = () => {
          clearTimeout(timer);
          timer = setTimeout(check, stillMs);
        };
        const observer = new MutationObserver(restart);
        observer.observe(document.body, { subtree: true, childList: true, characterData: true });
        restart();
        setTimeout(finish, limitMs);
      }),
    [still, limit],
  );

/** Lets a fold or a menu that is still opening come to rest: half open, its content reaches past its own box. */
export const atRest = (page) =>
  page.evaluate(() => {
    const moving = document.getAnimations().filter((animation) => animation.playState === "running" && Number.isFinite(animation.effect?.getComputedTiming().endTime));
    return Promise.race([Promise.allSettled(moving.map((animation) => animation.finished)), new Promise((done) => setTimeout(done, 1500))]).then(() => {});
  });

/** The layout problems on the page once it is at rest. */
export async function layoutFindings(page) {
  await atRest(page);
  // Every size here depends on the text's width, so a run on the fallback font would report other things.
  if (!(await page.evaluate(() => [...document.fonts].some((face) => face.status === "loaded")))) throw new Error("the web fonts did not load");
  return (await page.evaluate(detectInPage, { tapTargetPx: TAP_TARGET_PX, touchMaxWidth: TOUCH_MAX_WIDTH })).filter(blocks);
}

/** Runs `work` on every item, `jobs` at a time. */
export async function inParallel(items, jobs, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: jobs }, async () => {
    for (let item = queue.shift(); item; item = queue.shift()) await work(item);
  }));
}
