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
import { armPopups, beginPopups, leftBehind, openedPopups } from "./awayPress.mjs";
import { detectInPage, TAP_TARGET_PX, TOUCH_MAX_WIDTH } from "./detectors.mjs";
import { drawingsOf, missingPart } from "./drawings.mjs";
import { duplicateClassFindings, rawColourFindings } from "./source.mjs";
import { pageWideClasses } from "../../lint/selectorIndex.mjs";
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
check("unseen words that hold a place are not cut off", !on("clipped-text", "pre.clip"));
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
check("the same drawing of a theme twice at one place", seen("drawn-twice", "fest-piece", "error"));
check("a tall box with a short content", layoutBugs.some((finding) => finding.detector === "empty-band" && finding.selector.includes("hollow")));
const layoutClean = await runTouch(fixture("layout-clean.html"), 390);
const layoutKinds = ["overlap", "hit-area-overlap", "tight-padding", "misaligned", "loose-gap", "empty-band", "drawn-twice"];
check("a well laid out page raises no layout finding", !layoutClean.some((finding) => layoutKinds.includes(finding.detector)), JSON.stringify(layoutClean.filter((finding) => layoutKinds.includes(finding.detector)).map((f) => `${f.detector}: ${f.selector}`)));
// The shapes reported from screenshots (docs/UI-GUIDELINES.md): each must be caught again, on a desktop window.
const reported = await run(fixture("reported-bugs.html"), 1440);
const caught = (detector, fragment) => reported.some((finding) => finding.detector === detector && finding.selector.includes(fragment));
const listed = JSON.stringify(reported.map((finding) => `${finding.detector}: ${finding.selector}`));
check("a meter's knob outside its card", caught("spills-box", "div.meter"), listed);
check("a table cell's words over the next column", caught("spills-box", "td"), listed);
check("a count on its button's corner is not a spill", !reported.some((finding) => finding.detector === "spills-box" && finding.selector.includes("count")), listed);
check("suggestion chips may take a second line", !reported.some((finding) => finding.detector === "wrapped-row" && finding.selector.includes("flowing")), listed);
check("a tooltip outside its button is not a spill", !caught("spills-box", "#tip") && !reported.some((finding) => finding.detector === "spills-box" && finding.selector.includes("tipped")), listed);
check("a control clipped by a box that does not scroll", caught("cut-off", "div.clip"), listed);
check("a side panel that hangs below the window", caught("cut-off", "aside"), listed);
check("actions wrapping onto a second row", caught("wrapped-row", "div.acts"), listed);
check("a button label on two lines", caught("wrapped-row", "button.narrow"), listed);
check("a highlight that misses the selected option", caught("highlight-mismatch", "div.seg"), listed);
check("a caption crammed under a search box", caught("crammed", "span"), listed);
check("a field right under a card", caught("touching", "input"), listed);
check("a wide figure in a sticky rail's column", caught("sticky-collision", "figure"), listed);
const layoutNew = ["overlap", "spills-box", "cut-off", "wrapped-row", "highlight-mismatch", "crammed", "touching", "sticky-collision"];
const tidy = (await run(fixture("layout-clean.html"), 1440)).filter((finding) => layoutNew.includes(finding.detector));
check("the clean page raises none of those", tidy.length === 0, JSON.stringify(tidy.map((finding) => `${finding.detector}: ${finding.selector}: ${finding.message}`)));
/** A button far down a long page that opens a menu at itself: fixed to the window, a part of the page, or changing from over the button to under it. */
const menuPage = (kind) => `<body style="margin:0;height:3000px"><button style="position:absolute;top:300px;left:100px;height:30px">Open</button><script>
  document.querySelector("button").onclick = ({ target }) => {
    const menu = Object.assign(document.createElement("div"), { role: "menu", textContent: "Rename" });
    const under = () => target.getBoundingClientRect().bottom + 6;
    menu.style.cssText = "position:${kind === "absolute" ? "absolute" : "fixed"};left:100px;width:200px;height:120px;top:" + (${kind === "flipping"} ? target.getBoundingClientRect().top - 126 : under() + (${kind === "absolute"} ? scrollY : 0)) + "px";
    if (${kind === "flipping"}) addEventListener("scroll", () => (menu.style.top = under() + "px"));
    document.body.append(menu);
  };
</script>`;
for (const [kind, behind] of [["fixed", 1], ["absolute", 0], ["flipping", 0]]) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  await armPopups(context);
  const page = await context.newPage();
  await page.route("**/*", (route) => route.fulfill({ contentType: "text/html", body: menuPage(kind) }));
  await page.goto("http://menu.test/");
  await beginPopups(page);
  await page.click("button");
  const opened = await openedPopups(page);
  check(`a menu that is ${kind} ${behind ? "is left behind by a scroll" : "goes along with a scroll"}`, opened.length === 1 && (await leftBehind(page)).length === behind);
  await context.close();
}

{
  // The room above goes while the page scrolls down, so a menu above its button gets shorter and stays at the button's edge.
  const context = await browser.newContext({ viewport: { width: 800, height: 420 } });
  await armPopups(context);
  const page = await context.newPage();
  await page.goto(`data:text/html,${encodeURIComponent(`<body style="margin:0"><div style="height:310px"></div><button style="display:block;height:24px" aria-expanded="false">Menu</button><div style="height:1500px"></div>`)}`);
  await page.evaluate(() => {
    const button = document.querySelector("button");
    button.onclick = () => {
      button.setAttribute("aria-expanded", "true");
      const menu = document.createElement("div");
      menu.className = "k-menu";
      menu.textContent = "Move up, Move down, Duplicate";
      menu.style.cssText = "position:fixed;left:8px;width:240px;overflow:auto";
      document.body.append(menu);
      const place = () => {
        const { top } = button.getBoundingClientRect();
        const height = Math.min(290, top - 14);
        Object.assign(menu.style, { height: `${height}px`, top: `${top - 6 - height}px` });
      };
      place();
      addEventListener("scroll", place, true);
    };
  });
  await beginPopups(page);
  await page.click("button");
  const opened = await openedPopups(page);
  check("a menu that gets shorter with the room above it is not left behind", opened.length === 1 && (await leftBehind(page)).length === 0);
  await context.close();
}

await browser.close();

// Source detectors on a small stylesheet pair that holds the textarea-size kind of clash.
const clash = duplicateClassFindings([
  { name: "_a.scss", text: ".box { height: 250px; color: red; }\n@media (max-width: 600px) { .box { height: 10px; } }" },
  { name: "_b.scss", text: ".box { height: 90px; color: red; }\n.other { height: 1px; }" },
]);
check("class set differently in two files", clash.length === 1 && clash[0].evidence.properties === "height" && clash[0].selector === ".box", JSON.stringify(clash.map((f) => f.message)));
check("same value in two files is not a clash", duplicateClassFindings([
  { name: "_a.scss", text: ".x { color: red; }" },
  { name: "_b.scss", text: ".x { color: red; }" },
]).length === 0);
check("the same selector under @media is an override, not a clash", duplicateClassFindings([
  { name: "_a.scss", text: ".x { color: red; }" },
  { name: "_b.scss", text: "@media (max-width: 600px) { .x { color: blue; } }" },
]).length === 0);
check("a nested selector clashes like a plain one", duplicateClassFindings([
  { name: "_a.scss", text: ".ws .fold { padding: 4px 0; }" },
  { name: "_b.scss", text: ".ws { .fold { display: grid; padding: 9px; } }" },
])[0]?.selector === ".ws .fold");
const lists = [
  { name: "_tools.scss", text: ".at { display: grid; }\n.card { padding: 1px; }" },
  { name: "_assistant.scss", text: ".rec .at { color: red; }\n.list:has(> .at) { gap: 1px; }\n.wrap .card { margin: 0; }" },
  { name: "_kit.scss", text: ".card { border: 0; }" },
];
const wide = pageWideClasses(lists, { kits: ["_kit.scss"] });
const reaches = (name, file) => wide.some((entry) => entry.name === name && entry.file === file);
check("a page-wide class that reaches another component's element", reaches("at", "_assistant.scss"), JSON.stringify(wide));
check("a kit's class declared a second time, but not one restyled in place", reaches("card", "_tools.scss") && !reaches("card", "_assistant.scss"), JSON.stringify(wide));
check("a class both files agree on is left out by name", !pageWideClasses(lists, { kits: ["_kit.scss"], adjusted: ["at"] }).some((entry) => entry.name === "at"));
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

// The Safari check: a drawing that loses its arrowhead is seen, one that only lies between two pixels is not.
const drawn = async ({ arrow = true, moved = 0 }) => {
  const page = await artist.newPage({ viewport: { width: 390, height: 400 }, deviceScaleFactor: 2 });
  await page.setContent(`<main><svg width="300" height="80" style="transform: translate(${moved}px, ${moved}px)"><rect x="8" y="24" width="60" height="32" rx="6" fill="#d8e6f0" stroke="#065da0"/><path d="M68 40H200" stroke="#065da0" stroke-width="1.6"/>${arrow ? '<path d="M200 34L212 40L200 46Z" fill="#065da0"/>' : ""}</svg></main>`);
  const [{ parts }] = await drawingsOf(page);
  await page.close();
  return parts[0].picture;
};
const artist = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const whole = await drawn({});
check("a drawing without its arrowhead lacks a part", missingPart(whole, await drawn({ arrow: false })) !== null);
check("a drawing half a pixel away is all there", missingPart(whole, await drawn({ moved: 0.4 })) === null);
await artist.close();

process.exit(failed ? 1 : 0);
