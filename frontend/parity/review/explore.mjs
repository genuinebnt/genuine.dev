/**
 * Clicks its way through every page and checks whatever opens. layout-screens.mjs only holds the panels somebody
 * thought to list, so a fold, tab, menu or dialog nobody listed was never looked at. This one finds them itself: it
 * presses every control of a page once, runs the layout detectors on each new state, and goes on with the controls
 * that appeared. A popup that a press brought up must stay beside its control while the page scrolls, and go away again on a
 * press beside it and on Escape (awayPress.mjs).
 *
 *   node parity/review/explore.mjs [--only editor,library] [--widths 1440,390] [--update] [--jobs 4] [--shots DIR] [--live] [--counts] [--shard 1/3] [--font serif]
 *
 * Nothing it presses can change data: every request that is not a read is answered with an error, which also puts the
 * failure states on screen; the ones that ask the model get a made-up answer (answers.mjs), so its cards show. Findings that predate the check are in known-hidden.txt; the list can only shrink. Each new
 * finding gets a crop with the problem boxed in parity/hidden-out/, and the presses that lead to it.
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";
import { answerFor } from "./answers.mjs";
import { armPopups, beginPopups, leftBehind, openedPopups, pressBeside, stillOpen } from "./awayPress.mjs";
import { cropWithBox } from "./crop.mjs";
import { TOUCH_MAX_WIDTH } from "./detectors.mjs";
import { causeSelector } from "./findings.mjs";
import { SCREENS } from "./layout-screens.mjs";
import { armMotion, beginMotion, motionGaps } from "./motionGaps.mjs";
import { api, atRest, base, layoutFindings, login, openPage, option, quiet, refusals, revisit, visit } from "./site.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const only = option("only", "").split(",").filter(Boolean);
const widths = option("widths", "1440,390").split(",").map(Number);
const jobs = Number(option("jobs", "4"));
const shots = option("shots", "");
/** `--shard 2/3` takes the second third of the pages, for CI to run them side by side. */
const [shard, shards] = option("shard", "1/1").split("/").map(Number);
const update = process.argv.includes("--update");
/** `--motion` judges how each press moves (motionGaps.mjs) in place of the layout it leads to. */
const motion = process.argv.includes("--motion");
const knownPath = join(here, "known-hidden.txt");
const outDir = option("out", join(here, "..", "hidden-out"));

/** Presses per page and width. A page that needs more is reported as not covered, never quietly cut short. */
const MAX_PRESSES = 600;
/** How long a press may load before the page is judged as it is; a request that stays open (a stream) is not waited for longer. */
const LOADING_MS = 2000;
/** How often a page may be loaded again after it moved on by itself, before it counts as broken. */
const MOST_STUMBLES = 8;
/** How many controls that sit in the same place in the markup get pressed: the rows of a list open the same thing. */
const MOST_ALIKE = 2;
/** The same for controls that open something of their own (a tab, a fold, a menu), which differ more often. */
const MOST_OPENERS = 24;

/**
 * Lists the controls on screen that can be pressed, topmost layer first, and tags each so it can be found again.
 * `kind` is where the control sits in the markup: the rows of a list share it, so two of a kind stand for the rest,
 * except for controls that say they open something of their own (a tab, a fold, a menu).
 */
function listControls() {
  const CONTROLS = "button, summary, input[type=search], [role=button], [role=tab], [role=menuitem], [role=menuitemradio], [role=menuitemcheckbox], [role=radio], [role=switch], [role=combobox], [aria-haspopup]";
  const OPENERS = "summary, [role=tab], [aria-expanded], [aria-haspopup]";
  const STATE = /^(on|off|open|cur|now|sel|active|current|selected|is-.*|has-.*)$/;
  const shown = (element) => element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && element.getClientRects().length > 0;
  const layers = [...document.querySelectorAll("[role=dialog], [role=alertdialog], [role=menu], [role=listbox], [popover]")].filter(shown).reverse();
  const seen = new Set();
  const list = [];
  for (const scope of [...layers, document.body]) {
    for (const element of scope.querySelectorAll(CONTROLS)) {
      if (seen.has(element) || !shown(element) || element.closest("[inert], [aria-hidden=true]") || element.matches(":disabled, [aria-disabled=true]")) continue;
      seen.add(element);
      const kind = [];
      for (let node = element; node && node !== document.body && kind.length < 4; node = node.parentElement) {
        kind.unshift(node.tagName.toLowerCase() + [...node.classList].filter((name) => !STATE.test(name)).slice(0, 2).map((name) => `.${name}`).join(""));
      }
      const name = (element.getAttribute("aria-label") || element.textContent || element.getAttribute("title") || "").trim().replace(/\s+/g, " ").slice(0, 60);
      const id = `${kind.join(">")}|${name.replace(/\d+/g, "#")}`;
      element.setAttribute("data-explore", id);
      list.push({ id, kind: kind.join(">"), name: name || kind.at(-1), opener: element.matches(OPENERS), field: element.matches("input, textarea") });
    }
  }
  return list;
}

/** What is on screen, so a press that changed nothing is not measured again. */
const fingerprint = () => `${document.querySelectorAll("*").length}:${document.body.innerText.length}`;

/** One page at one width: every control met so far, the presses that brought it up, and whether it had its turn. */
const makeCell = (screen, width) => ({ screen, width, met: new Map(), presses: 0, waiting: [], workers: 0, taken: false, started: false, stopped: false });

/** Works through a cell's controls. Several workers may share a cell; each has a browser page of its own. */
async function explore(cell) {
  const { screen, width, met, waiting } = cell;
  const label = `${screen.name} at ${width}px`;
  const { context, page, blocked } = await openPage(browser, { ...screen, mock }, width, screen.auth ? owner : null, motion ? "no-preference" : "reduce");
  if (motion) await armMotion(context);
  else await armPopups(context);
  await context.route("**/*", (route) => {
    const request = route.request();
    if (["GET", "HEAD", "OPTIONS"].includes(request.method())) return route.fallback();
    const answer = answerFor(request.method(), request.url(), request.postData());
    // No CORS headers of our own: Playwright adds the ones a request with the sign-in cookie needs, and "*" is refused for it.
    if (answer) return route.fulfill({ json: answer });
    return route.fulfill({ status: 503, json: { error: "The layout check does not change anything." } });
  });
  // "Leave this page?" is never asked: a page that starts leaving on its own while the check already leaves asks it a second
  // time, on a page that is gone, where no answer reaches it and the tab hangs.
  await context.addInitScript(() => addEventListener("beforeunload", (event) => event.stopImmediatePropagation(), true));
  const browserTab = await context.newCDPSession(page);
  page.on("dialog", (dialog) => dialog.accept().catch(() => {}));
  page.on("popup", (popup) => popup.close().catch(() => {}));

  // What a press loads (a list, a preview) is part of what it brings up, so it is waited for before the page is judged.
  const loading = new Set();
  page.on("request", (request) => ["fetch", "xhr"].includes(request.resourceType()) && loading.add(request));
  for (const event of ["requestfinished", "requestfailed"]) page.on(event, (request) => loading.delete(request));
  const loaded = async () => {
    const limit = Date.now() + LOADING_MS;
    while (loading.size > 0 && Date.now() < limit) await new Promise((done) => setTimeout(done, 50));
    loading.clear();
    await quiet(page, 100, 700);
  };

  let trail = [];
  /** The press a control came up on: with that one's own way there, the shortest way back to it. */
  let latest = null;
  const meet = async () => {
    const shown = await page.evaluate(listControls);
    for (const control of shown) {
      if (met.has(control.id)) continue;
      const kind = `${width}|${control.kind}`;
      const count = perKind.get(kind) ?? 0;
      const repeat = pressedOnce.has(`${width}|${control.id}`) || count >= (control.opener ? MOST_OPENERS : MOST_ALIKE);
      const entry = { ...control, way: latest ? [...latest.way, latest] : [], done: repeat };
      met.set(control.id, entry);
      if (repeat) continue;
      perKind.set(kind, count + 1);
      pressedOnce.add(`${width}|${control.id}`);
      waiting.push(entry);
    }
    return shown.map((control) => met.get(control.id));
  };
  const press = async (control) => {
    const target = page.locator(`[data-explore=${JSON.stringify(control.id)}]`).first();
    if (motion) await atRest(page).then(() => beginMotion(page));
    else await beginPopups(page);
    const click = () => target.click({ timeout: 500 }).then(() => true, () => false);
    if (!(await click())) {
      // Something lies over it, usually a dialog or a menu: Escape closes that, as a person would.
      await page.keyboard.press("Escape");
      await quiet(page, 100, 700);
      if (!(await click())) await target.dispatchEvent("click", {}, { timeout: 300 }).catch(() => {});
    }
    if (control.field) await page.keyboard.type("ru");
    trail.push(control);
    latest = control;
    await quiet(page, 100, 700);
    if (loading.size > 0) await loaded();
  };
  const lookAtMotion = async () => {
    // What someone types is answered in place: a list that moved on every letter could not be read.
    if (latest?.field) return;
    for (const gap of await motionGaps(page)) {
      const key = `${width}|${gap.kind}|${gap.place}`;
      const earlier = found.get(key);
      if (earlier) {
        earlier.screens.add(screen.name);
        continue;
      }
      const message = `${gap.kind} in one step (${Math.round(gap.box.width)}×${Math.round(gap.box.height)}px): ${gap.text}`;
      const trail = latest ? [...latest.way, latest].map((control) => control.name).join(" › ") : "";
      if (process.argv.includes("--live")) console.log(`${key} on ${screen.name}: ${message}; pressed: ${trail}`);
      const crop = join(outDir, `${screen.name}-${width}-${found.size}.png`);
      found.set(key, { screens: new Set([screen.name]), finding: { message }, crop, trail });
      await cropWithBox(page, gap.box, crop).catch(() => {});
    }
  };
  /** Leaves the popups the last press opened in one way, and reports those still there; false when there was none to judge. Each is judged once per width. */
  const leavePopups = async (how, leave) => {
    const popups = (await openedPopups(page)).filter(({ place }) => !left.has(`${width}|${how}|${place}`));
    if (popups.length === 0) return false;
    // What the popup holds gets its turn later, by the press that opens it again.
    await meet();
    for (const { place } of popups) left.add(`${width}|${how}|${place}`);
    if (!(await leave())) return true;
    const open = await stillOpen(page);
    await quiet(page, 100, 700);
    const trail = [...latest.way, latest].map((control) => control.name).join(" › ");
    for (const { place, text, box } of popups) {
      const key = `${width}|open after ${how}|${place}`;
      if (process.argv.includes("--live")) console.log(`${open.includes(place) ? "STAYS" : "closes"} ${key} on ${screen.name}; pressed: ${trail}`);
      if (!open.includes(place) || found.has(key)) continue;
      const crop = join(outDir, `${screen.name}-${width}-${found.size}.png`);
      found.set(key, { screens: new Set([screen.name]), finding: { message: `${text}: give it useDismiss, useFloatingMenu or a Scrim, or data-stays-open when it is meant to stay` }, crop, trail });
      await cropWithBox(page, box, crop).catch(() => {});
    }
    return true;
  };
  /** Scrolls the page under what the last press opened, and reports what does not go along with the control it hangs from. */
  const lookScrolled = async () => {
    const popups = await openedPopups(page);
    if (popups.every(({ place }) => left.has(`${width}|scrolled|${place}`))) return;
    for (const { place } of popups) left.add(`${width}|scrolled|${place}`);
    const behind = await leftBehind(page);
    for (const { place, text, box } of popups) {
      const key = `${width}|left behind by a scroll|${place}`;
      if (process.argv.includes("--live")) console.log(`${behind.includes(place) ? "BEHIND" : "along"} ${key} on ${screen.name}`);
      if (!behind.includes(place) || found.has(key)) continue;
      const crop = join(outDir, `${screen.name}-${width}-${found.size}.png`);
      found.set(key, { screens: new Set([screen.name]), finding: { message: `${text}: place it with useBeside, or useFloatingMenu when it hangs from a button` }, crop, trail: [...latest.way, latest].map((control) => control.name).join(" › ") });
      await cropWithBox(page, box, crop).catch(() => {});
    }
  };
  /** Scrolls under what the last press opened, presses beside it, then opens it again and presses Escape. */
  const lookAway = async () => {
    const opener = latest;
    await lookScrolled();
    if (!(await leavePopups("a press beside it", () => pressBeside(page, width <= TOUCH_MAX_WIDTH))) || opener.field) return;
    if ((await stillOpen(page)).length === 0 && (await onScreen(opener))) await press(opener);
    await leavePopups("Escape", () => page.keyboard.press("Escape").then(() => true));
  };
  const look = async () => {
    if (motion) return lookAtMotion();
    for (const finding of await layoutFindings(page)) {
      const key = `${width}|${finding.detector}|${causeSelector(finding.selector)}`;
      const earlier = found.get(key);
      if (earlier) {
        earlier.screens.add(screen.name);
        continue;
      }
      if (process.argv.includes("--live")) console.log(`${key} on ${screen.name}: ${finding.message}`);
      const crop = join(outDir, `${screen.name}-${width}-${found.size}.png`);
      found.set(key, { screens: new Set([screen.name]), finding, crop, trail: (latest ? [...latest.way, latest] : []).map((control) => control.name).join(" › ") });
      await cropWithBox(page, finding.box, crop).catch(() => {});
    }
  };
  const openPanel = async () => {
    if (!screen.open) return;
    await screen.open(page);
    await quiet(page, 300, 3000);
  };
  const start = async () => {
    trail = [];
    latest = null;
    // What the presses so far left in the browser (an assistant opened over the page) is not where the way to a control began.
    // The browser forgets it, not the page: a press may be leaving the page at this moment, and a script in it would be lost.
    await browserTab.send("Storage.clearDataForOrigin", { origin: new URL(base).origin, storageTypes: "local_storage" });
    await revisit(page, screen.route);
    await openPanel();
  };
  const onScreen = async (control) => {
    await meet();
    return (await page.locator(`[data-explore=${JSON.stringify(control.id)}]`).count()) > 0;
  };
  /** Presses the way to a control from the page as it is now; false when a step of it is not there. */
  const reach = async (control) => {
    for (const step of control.way) {
      if (await onScreen(control)) return true;
      if (!(await onScreen(step))) return false;
      await press(step);
    }
    return onScreen(control);
  };
  const take = (entry) => {
    entry.done = true;
    waiting.splice(waiting.indexOf(entry), 1);
    return entry;
  };
  try {
    await visit(page, screen);
    await openPanel();
    const home = new URL(page.url()).pathname;
    if (!cell.started) {
      cell.started = true;
      if (!motion) await look();
    }
    /** One press and what it brought up; false when nothing is left to press. */
    const turn = async () => {
      let next = (await meet()).find((control) => !control.done);
      if (next) take(next);
      else {
        // Nothing new on screen: go back to a control that was met but closed again before its turn. The page as it is
        // usually still has the way there (the button of a menu that closed), which saves loading it again.
        if (waiting.length === 0) return false;
        next = take(waiting[0]);
        if (!(await reach(next))) {
          await start();
          if (!(await reach(next))) return true;
        }
      }
      if (++cell.presses > MAX_PRESSES) {
        cell.stopped = true;
        broken.push(`${label}: controls left after ${MAX_PRESSES} presses`);
        return false;
      }
      const before = await page.evaluate(fingerprint);
      const stayed = await press(next).then(() => new URL(page.url()).pathname === home, () => false);
      if (!stayed) {
        await start();
        return true;
      }
      if ((await page.evaluate(fingerprint)) === before) {
        trail.pop();
        return true;
      }
      if (shots) await page.screenshot({ path: join(shots, `${screen.name}-${width}-${String(cell.presses).padStart(3, "0")}-${next.name.replace(/\W+/g, "_").slice(0, 40)}.png`) });
      await look();
      if (!motion) await lookAway();
      return true;
    };
    // A press that leaves the page a moment later takes the ground from under the next step: load the page and go on.
    let stumbles = 0;
    while (!cell.stopped) {
      const more = await turn().catch(async (error) => {
        if (++stumbles > MOST_STUMBLES) throw error;
        await start();
        return true;
      });
      if (!more) break;
    }
  } catch (error) {
    await page.screenshot({ path: join(outDir, `stuck-${screen.name}-${width}.png`) }).catch(() => {});
    broken.push(`${label}, after ${trail.slice(-3).map((control) => control.name).join(" › ") || "loading it again"}: ${stuckOn(error)}`);
  } finally {
    if (blocked.size) broken.push(`${label}: ${refusals(blocked)}`);
    await context.close();
  }
}

/** What an error says went wrong, with the thing it waited for and what lay over it, which Playwright puts further down. */
function stuckOn(error) {
  const [first, ...log] = stripVTControlCharacters(String(error.message)).split("\n").map((line) => line.replace(/^[\s-]+/, ""));
  const wanted = log.find((line) => line.startsWith("waiting for "));
  const over = log.findLast((line) => line.includes("intercepts pointer events"));
  return [first, wanted, over].filter(Boolean).join(" | ");
}

/** Starts the next page, or helps with the one that has most left, so one long page does not hold up the run. */
async function work() {
  while (cells.some((cell) => !cell.taken || cell.workers > 0)) {
    const open = cells.filter((cell) => !cell.stopped && cell.waiting.length > 6 * cell.workers);
    const cell = cells.find((each) => !each.taken) ?? open.sort((a, b) => b.waiting.length - a.waiting.length)[0];
    if (!cell) {
      await new Promise((done) => setTimeout(done, 500));
      continue;
    }
    cell.taken = true;
    cell.workers += 1;
    await explore(cell);
    cell.workers -= 1;
  }
}

/**
 * One start per route: a panel that is listed with steps to open it is one this check finds by itself, unless its row
 * says `explore` because no press brings it up (typing "/", selecting text, a right-click). A festival only draws on a
 * page and brings no controls of its own, so its page is pressed through once, undressed.
 */
const isDressed = (screen) => screen.route.includes("?festival=");
const starts = [...new Map(SCREENS.filter((screen) => (!screen.open || screen.explore) && !isDressed(screen)).map((screen) => [screen.explore ? screen.name : screen.route, screen])).values()].filter((screen) => only.length === 0 || only.includes(screen.name));
if (starts.length === 0) throw new Error(`no page called ${only.join(", ")}`);
const owner = await login();
// A seeded site has every AI feature switched off and no key, which would hide their buttons and cards.
const { features } = await (await fetch(`${api}/api/admin/ai/features`, { headers: { authorization: `Bearer ${owner.token}` } })).json();
const mock = {
  "/api/admin/ai/features": { features: features.map((feature) => ({ ...feature, on: true })) },
  "/api/admin/ai/availability": { model: "example-model", monthly_cap_cents: 1000, spent_cents: 120, selection_only: false, reads: { pictures: true, pdf: false }, features: features.map(({ feature }) => ({ feature, state: "ready" })) },
};
const cells = starts.flatMap((screen) => (screen.widths ? widths.filter((width) => screen.widths.includes(width)) : widths).map((width) => makeCell(screen, width))).filter((_, index) => index % shards === shard - 1);
const known = new Set(existsSync(knownPath) ? readFileSync(knownPath, "utf8").split("\n").filter((line) => line && !line.startsWith("#")) : []);
const found = new Map();
/** What had its turn on any page: the header, the reading pill or a row's menu is one component wherever it shows. */
const pressedOnce = new Set();
const perKind = new Map();
/** The popups that were left, and how: by a press beside them or by Escape. */
const left = new Set();
const broken = [];
rmSync(outDir, { recursive: true, force: true });
for (const directory of [outDir, shots].filter(Boolean)) mkdirSync(directory, { recursive: true });

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
await Promise.all(Array.from({ length: jobs }, work));
await browser.close();

if (process.argv.includes("--counts")) for (const cell of cells) console.log(`${cell.screen.name} at ${cell.width}px: ${cell.presses} presses`);
console.log(`\n${cells.reduce((sum, cell) => sum + cell.presses, 0)} controls pressed on ${cells.length} page(s) and width(s), ${found.size} layout finding(s)`);
if (broken.length) console.log(`\nCould not finish:\n  ${broken.sort().join("\n  ")}`);
if (update) {
  if (broken.length) process.exit(1);
  writeFileSync(knownPath, `# Findings of parity/review/explore.mjs that predate it (docs/UI-GUIDELINES.md). Delete a line when you fix it; never add one by hand.\n${[...found.keys()].sort().join("\n")}\n`);
  process.exit(0);
}
const fresh = [...found].filter(([key]) => !known.has(key));
for (const [key, { screens, finding, crop, trail }] of fresh.sort()) {
  console.error(`\n${key}\n    ${finding.message}\n    on ${[...screens].join(", ")}; pressed: ${trail || "nothing"}\n    ${crop}`);
}
if (only.length === 0 && shards === 1) {
  const fixed = [...known].filter((key) => !found.has(key));
  if (fixed.length) console.log(`\n${fixed.length} known finding(s) no longer show; run with --update to drop them from the list.`);
}
process.exit(fresh.length || broken.length ? 1 : 0);
