/**
 * The golden set for the deterministic detectors: a page with known bugs must raise each of them, and a clean
 * page must raise none. This is the eval the review agent's detectors are held to (docs/AGENT-PLAN.md §55).
 *
 *   node parity/review/selftest.mjs
 */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { detectInPage, TAP_TARGET_PX, TOUCH_MAX_WIDTH } from "./detectors.mjs";
import { duplicateClassFindings, rawColourFindings, topLevelRules } from "./source.mjs";
import { groupByCause, makeFinding } from "./findings.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name) => readFileSync(join(here, "fixtures", name), "utf8");
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${detail}`}`);
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
async function run(html, width) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  await page.setContent(html);
  const raw = await page.evaluate(detectInPage, { tapTargetPx: TAP_TARGET_PX, touchMaxWidth: TOUCH_MAX_WIDTH });
  await page.close();
  return raw;
}

const bugs = await run(fixture("bugs.html"), 390);
const on = (detector, fragment) => bugs.some((finding) => finding.detector === detector && finding.selector.includes(fragment));
check("screen-reader-only text is not a bug", !bugs.some((finding) => finding.selector.includes("#sr") || finding.selector.includes("span") && finding.detector === "clipped-text"));
check("page that scrolls sideways", on("horizontal-overflow", "body"));
check("element past the right edge", on("horizontal-overflow", "div.wide"));
check("element left of the window", on("outside-viewport", "div.left"));
check("text cut with no ellipsis", on("clipped-text", "div.clip"));
check("small tap target on a phone", on("tap-target", "button.tiny"));
check("image with no alt", on("missing-alt", "img"));
check("button with no name", bugs.some((finding) => finding.detector === "missing-label" && finding.message.startsWith("Control")));
check("field with only a placeholder", bugs.some((finding) => finding.detector === "missing-label" && finding.message.startsWith("Field")));
check("content with no size", on("collapsed-box", "div.gone"));

const desktop = await run(fixture("bugs.html"), 1440);
check("tap targets are not judged on a desktop width", !desktop.some((finding) => finding.detector === "tap-target"));

const clean = await run(fixture("clean.html"), 390);
check("clean page raises nothing", clean.length === 0, JSON.stringify(clean.map((finding) => `${finding.detector}: ${finding.selector}`)));
// Layout detectors: overlap, touch hit areas, tight padding and almost-aligned stacks.
async function runTouch(html, width) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.setContent(html);
  const raw = await page.evaluate(detectInPage, { tapTargetPx: TAP_TARGET_PX, touchMaxWidth: TOUCH_MAX_WIDTH });
  await context.close();
  return raw;
}
const layoutBugs = await runTouch(fixture("layout-bugs.html"), 390);
const seen = (detector, fragment, severity) => layoutBugs.some((finding) => finding.detector === detector && (finding.selector.includes(fragment) || finding.message.includes(fragment)) && (!severity || finding.severity === severity));
check("two things in flow on top of each other is an error", seen("overlap", "btn", "error"), JSON.stringify(layoutBugs.filter((f) => f.detector === "overlap").map((f) => f.selector)));
check("a positioned button over the next paragraph is a warning", layoutBugs.some((finding) => finding.detector === "overlap" && finding.severity === "warn" && (finding.selector.includes("ghost") || finding.message.includes("ghost"))));
check("two small controls claiming the same touch area", seen("hit-area-overlap", "button"));
check("text touching the edge of its box", seen("tight-padding", "card"));
check("blocks almost on one left edge", seen("misaligned", "stack"));
check("one gap far bigger than the rest", layoutBugs.some((finding) => finding.detector === "loose-gap" && finding.evidence.gap >= 60), JSON.stringify(layoutBugs.filter((f) => f.detector === "loose-gap").map((f) => f.message)));
check("a tall box with a short content", layoutBugs.some((finding) => finding.detector === "empty-band" && finding.selector.includes("hollow")));
const layoutClean = await runTouch(fixture("layout-clean.html"), 390);
const layoutKinds = ["overlap", "hit-area-overlap", "tight-padding", "misaligned", "loose-gap", "empty-band"];
check("a well laid out page raises no layout finding", !layoutClean.some((finding) => layoutKinds.includes(finding.detector)), JSON.stringify(layoutClean.filter((finding) => layoutKinds.includes(finding.detector)).map((f) => `${f.detector}: ${f.selector}`)));
await browser.close();

// Source detectors on a small stylesheet pair that holds the textarea-size kind of clash.
const clash = duplicateClassFindings([
  { name: "_a.scss", text: ".box { height: 250px; color: red; }\n@media (max-width: 600px) { .box { height: 10px; } }" },
  { name: "_b.scss", text: ".box { height: 90px; color: red; }\n.other { height: 1px; }" },
]);
check("class set differently in two files", clash.length === 1 && clash[0].evidence.property === "height" && clash[0].selector === ".box", JSON.stringify(clash.map((f) => f.message)));
check("same value in two files is not a clash", duplicateClassFindings([
  { name: "_a.scss", text: ".x { color: red; }" },
  { name: "_b.scss", text: ".x { color: red; }" },
]).length === 0);
check("rules inside @media or nested rules are overrides", topLevelRules("@media (a) { .x { color: red; } }\n.p { &:hover { color: blue; } }").length === 0);
const colours = rawColourFindings([
  { name: "_tokens.scss", text: ":root { --a: #fff; }" },
  { name: "_x.scss", text: ".x { color: #ff0000; border: 1px solid var(--line); background: rgba(0,0,0,.5); }\n/* #123456 in a comment */\n.y { --own: #abc; }" },
]);
check("raw colours outside the token file, not in comments or custom properties", colours.length === 1 && colours[0].evidence.colours.length === 2, JSON.stringify(colours));

// One wrong class on six screens is one finding group.
const six = ["Main", "Writing", "Post", "Series", "Topic", "Status"].map((screen) => makeFinding({ detector: "tap-target", severity: "warn", message: "Tap target is 20×20px, under 44px", selector: "nav > a.k-tab:nth-child(3)", screen }));
const groups = groupByCause(six);
check("the same cause on six screens groups to one", groups.length === 1 && groups[0].count === 6 && groups[0].screens.length === 6);
check("a malformed finding is refused", (() => { try { makeFinding({ detector: "nope", severity: "warn", message: "x" }); return false; } catch { return true; } })());

process.exit(failed ? 1 : 0);
