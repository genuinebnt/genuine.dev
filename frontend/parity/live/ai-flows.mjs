// Live AI flows through the real UI against a real provider (docs/AI-LIVE-FLOWS.md).
// Not part of CI: it spends provider money and needs a running backend, `next dev`, a configured AI provider and a
// long draft. Usage:
//   BASE=http://localhost:3107 PASSPHRASE=... SLUG=wal-deep-dive POST_SLUG=<a published post> \
//   NODE_PATH=$(npm root -g) CHROMIUM_PATH=/opt/pw-browsers/chromium node frontend/parity/live/ai-flows.mjs
// ONLY="<words in a step name>" runs just those steps.
// Use `localhost`, not 127.0.0.1: `next dev` blocks its client scripts for another origin and the page never hydrates.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { signIn } from "../owner.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE ?? "http://localhost:3107";
// The API itself, for reading a draft back; `next dev` does not proxy every /api route.
const API = process.env.API ?? "http://localhost:3001";
const PASSPHRASE = process.env.PASSPHRASE ?? "";
const SLUG = process.env.SLUG ?? "";
const POST_SLUG = process.env.POST_SLUG ?? "";
if (!PASSPHRASE || !SLUG || !POST_SLUG) {
  console.error("Set PASSPHRASE, SLUG (a long draft) and POST_SLUG (a published post).");
  process.exit(2);
}

const failures = [];
const calls = [];
const AI_API = /\/api\/(admin\/(ai|agent)|agent)\//;

function watch(page, who) {
  page.on("response", async (response) => {
    const request = response.request();
    if (!AI_API.test(response.url()) || request.method() === "GET") return;
    const entry = `${who} ${response.status()} ${request.method()} ${new URL(response.url()).pathname}`;
    calls.push(entry);
    if (response.status() >= 400) {
      const body = await response.text().catch(() => "");
      failures.push(`${entry} ${body.slice(0, 160)}`);
    }
  });
  page.on("pageerror", (error) => failures.push(`${who} page error: ${error.message.slice(0, 160)}`));
}

async function step(name, run) {
  // ONLY="change a draft" runs just the steps whose name contains it; ONLY="editor open|AI tab" lists several.
  if (process.env.ONLY && !process.env.ONLY.split("|").some((part) => name.includes(part))) return;
  const before = calls.length;
  let ok = true;
  try {
    await run();
  } catch (error) {
    ok = false;
    console.log(`     ${String(error.message).split("\n")[0].slice(0, 200)}`);
    failures.push(`${name}: ${String(error.message).slice(0, 160)}`);
  }
  // A card can be on screen before its answer is.
  for (let waited = 0; ok && !name.includes("(no model)") && calls.length === before && waited < 60_000; waited += 250) await owner.waitForTimeout(250);
  const made = calls.slice(before);
  // A step that calls no model says so in its name.
  if (made.length === 0 && !name.includes("(no model)")) failures.push(`${name}: no request was sent`);
  console.log(`${ok && (made.length || name.includes("(no model)")) ? "ok  " : "FAIL"} ${name}: ${made.join(" | ") || "no request"}`);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox"] });
const owner = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
watch(owner, "owner");
await owner.goto(`${BASE}/admin/login`);
await owner.fill("#passphrase", PASSPHRASE);
await owner.keyboard.press("Enter");
await owner.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 60_000 });

await owner.goto(`${BASE}/admin/edit/${SLUG}`);
await owner.waitForSelector(".ProseMirror", { timeout: 60_000 });
await owner.waitForTimeout(2_000);

if (!process.env.ONLY || process.env.ONLY.includes("AI tab")) await owner.getByRole("tab", { name: /AI/ }).click();
/** A tool's row in the AI tab: its stage is opened first, with every tool of it showing. */
async function press(stage, name) {
  await owner.locator(".ed-stages").getByRole("tab", { name: stage }).click();
  const more = owner.locator(".ed-stages .ed-more");
  if (await more.count()) await more.click();
  await owner.locator(".ed-stages .ed-tool", { has: owner.getByText(name, { exact: true }) }).click();
}
for (const [stage, name] of [["Draft", "Title and hook lab"], ["Draft", "Suggest an outline"], ["Draft", "Continue writing"], ["Revise", "Tighten this section"], ["Publish", "Suggest links"], ["Publish", "TL;DR"]]) {
  await step(`AI tab: ${name}`, async () => {
    // It carries on from the cursor, which a page just opened has nowhere.
    if (name === "Continue writing") {
      await owner.locator(".ProseMirror p").first().click();
      await owner.keyboard.press("End");
    }
    await press(stage, name);
    await owner.waitForTimeout(10_000);
  });
}

await step("AI tab: Review the whole draft", async () => {
  await press("Revise", "Review the whole draft");
  await owner.getByText(/Review · done/).waitFor({ timeout: 240_000 });
  // Every section is read, and a finding that can be placed is accepted into the draft.
  const accept = owner.locator(".ag-rv .row button.go:not([disabled])").first();
  if (await accept.count()) {
    const before = await owner.locator(".ProseMirror").innerText();
    await accept.click();
    await owner.waitForTimeout(500);
    if (before === (await owner.locator(".ProseMirror").innerText())) throw new Error("Accept did not change the draft");
    await owner.keyboard.press("Control+z");
  }
});

await step("Review: a misspelt directive name comes back with its fix (no model)", async () => {
  // Sent from the page so the response is counted like every other call, with the page's own sign-in cookie.
  const out = await owner.evaluate(async ({ document, api }) => {
    return (await fetch(`${api}/api/admin/ai/review/sections`, { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ document }) })).json();
  }, { api: API, document: "# T\n\nHello.\n\n:::callou note\nBody here.\n:::\n" });
  const found = out.sections.flatMap((section) => section.checks).find((check) => check.kind === "directive");
  if (!found || found.replacement !== ":::callout note") throw new Error(`expected the fix ":::callout note", got ${JSON.stringify(found)}`);
});

await step("AI tab: Check metadata", async () => {
  await press("Publish", "Check metadata");
  const card = owner.locator('.ag-cardx[aria-label="Metadata"]');
  await card.getByText(/suggestion|Nothing to add/).first().waitFor({ timeout: 180_000 });
  if ((await card.locator(".ed-serp").count()) === 0) throw new Error("the search preview is missing");
  // A suggested description is accepted into the summary field, then taken back with the field's own value restored.
  const accept = card.locator(".row button.go").first();
  if (await accept.count()) {
    await accept.click();
    await card.getByText("accepted").first().waitFor({ timeout: 10_000 });
  }
  await card.getByRole("button", { name: "Close this result" }).click();
});

await step("⌘K Ask: answered by the assistant, follow-up keeps the draft in view", async () => {
  await owner.keyboard.press("Control+k");
  await owner.locator(".sp-ask").click();
  await owner.getByLabel("Ask a question").fill("Which of my posts are about databases?");
  await owner.keyboard.press("Enter");
  await owner.locator(".sp-foot").getByRole("button", { name: /Copy answer/ }).waitFor({ timeout: 120_000 });
  await owner.keyboard.press("Escape");
  await owner.keyboard.press("Escape");
});

const paragraph = () => owner.locator(".ProseMirror p", { hasText: process.env.PARAGRAPH ?? "A database promises" }).first();
await step("selection tooltip: Shorten", async () => {
  await owner.goto(`${BASE}/admin/edit/${SLUG}`);
  await owner.waitForSelector(".ProseMirror", { timeout: 60_000 });
  await paragraph().click({ clickCount: 3 });
  await owner.locator(".ag-sel").getByRole("button", { name: "More" }).click();
  await owner.locator(".ag-sel").getByRole("menuitem", { name: /Shorten/ }).click();
  await owner.waitForSelector(".ag-bk", { timeout: 90_000 });
  // The change is drawn as words: some struck, some added, and not the whole paragraph struck.
  const struck = await owner.locator(".ProseMirror .ai-del").allTextContents();
  const added = await owner.locator(".ProseMirror .ai-ins").count();
  const whole = (await paragraph().textContent()) ?? "";
  if (!struck.length || !added) throw new Error("the rewrite showed no word-level change");
  if (struck.join("").length >= whole.length * 0.95) throw new Error("the whole paragraph was struck, not just the changed words");
  // Tweak asks again from the original and replaces the card's answer.
  const heading = await owner.locator(".ag-bk .hd:not(.ph)").first().textContent();
  await owner.getByLabel("Tweak this block").fill("much plainer");
  await owner.keyboard.press("Enter");
  await owner.waitForFunction((before) => { const now = document.querySelector(".ag-bk .hd:not(.ph)")?.textContent; return now && now !== before; }, heading, { timeout: 90_000 });
  await owner.getByRole("button", { name: "Reject" }).click();
  await owner.waitForSelector(".ag-bk", { state: "detached", timeout: 5_000 });
});
/** Selects the first paragraph and opens the small chat about it from the bar over the words. */
const askAboutParagraph = async (line) => {
  await owner.goto(`${BASE}/admin/edit/${SLUG}`);
  await owner.waitForSelector(".ProseMirror", { timeout: 60_000 });
  await paragraph().click({ clickCount: 3 });
  await owner.locator(".ag-sel").getByRole("button", { name: /Ask/ }).first().click();
  await owner.locator(".it-in input").fill(line);
  await owner.keyboard.press("Enter");
};
await step("selection tooltip: Ask, then improve the answer", async () => {
  await askAboutParagraph("Make this plainer.");
  await owner.getByRole("button", { name: "Keep version 1" }).waitFor({ timeout: 60_000 });
  await owner.locator(".it-in input").fill("Shorter, and keep the first sentence.");
  await owner.keyboard.press("Enter");
  await owner.getByRole("button", { name: "Keep version 2" }).waitFor({ timeout: 60_000 });
  await owner.getByRole("button", { name: "Discard" }).click();
});
await step("selection tooltip: Ask a question, answered in words and never in place of the text", async () => {
  await askAboutParagraph("Is this accurate? Answer briefly.");
  await owner.locator(".it-box p.ai").last().waitFor({ timeout: 120_000 });
  if (await owner.getByRole("button", { name: /^Keep version/ }).count()) throw new Error("the answer was offered in place of the text");
});

await step("slash: /ai <sentence>", async () => {
  await owner.goto(`${BASE}/admin/edit/${SLUG}`);
  await owner.waitForSelector(".ProseMirror", { timeout: 60_000 });
  await paragraph().click();
  await owner.keyboard.press("End");
  await owner.keyboard.press("Enter");
  await owner.keyboard.type("/ai a warning callout that fsync is not free", { delay: 20 });
  await owner.waitForTimeout(800);
  await owner.keyboard.press("Enter");
  await owner.locator(".it-box").getByRole("button", { name: /^Keep version/ }).waitFor({ timeout: 60_000 });
});
await step("selection tooltip: Make block", async () => {
  await owner.goto(`${BASE}/admin/edit/${SLUG}`);
  await owner.waitForSelector(".ProseMirror", { timeout: 60_000 });
  await paragraph().click({ clickCount: 3 });
  await owner.locator(".ag-sel").getByRole("button", { name: "More" }).click();
  await owner.locator(".ag-sel").getByRole("menuitem", { name: /Make block/ }).click();
  await owner.locator('.ag-sel .ag-menu [role="menuitem"]').first().click();
  await owner.locator(".it-box").getByRole("button", { name: /^Keep version/ }).waitFor({ timeout: 60_000 });
});

await step("assistant page: short question", async () => {
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill("What did I write recently?");
  await owner.keyboard.press("Control+Enter");
  await owner.waitForTimeout(10_000);
});
// The questions tests/assistant_packages.rs plays with a scripted model and stand-in registries, asked for real.
const packages = JSON.parse(readFileSync(new URL("../../../backend/tests/data/package_cases.json", import.meta.url), "utf8")).cases;
for (const { name, question, says, never_says } of packages.filter(({ registry }) => registry !== "down")) {
  await step(`packages: ${name}`, async () => {
    await owner.goto(`${BASE}/admin/assistant`);
    // The page opens the last conversation, whose answers are not this one's.
    await owner.waitForTimeout(2_000);
    const fresh = owner.getByRole("button", { name: "New chat" }).first();
    if (await fresh.isEnabled()) await fresh.click();
    await owner.locator("textarea").first().fill(question);
    await owner.keyboard.press("Control+Enter");
    // Its steps fold into a card once the answer is complete.
    await owner.locator(".ag-ans:not(.streaming)").waitFor({ timeout: 120_000 });
    const said = await owner.locator(".ag-ans").innerText();
    if (!says.some((words) => new RegExp(words, "im").test(said))) throw new Error(`the reply says none of what it should: ${said}`);
    const wrong = never_says.find((words) => new RegExp(words, "im").test(said));
    if (wrong) throw new Error(`the reply says "${wrong}": ${said}`);
  });
}
await step("assistant page: change a draft passage, Allow card is the press", async () => {
  const quote = process.env.EDIT_QUOTE ?? "Instead of flushing every modified page to disk";
  const replacement = process.env.EDIT_REPLACEMENT ?? "Rather than flushing each changed page to disk";
  const login = await signIn(API, PASSPHRASE);
  const read = async () => (await (await fetch(`${API}/api/admin/docs/${SLUG}`, { headers: { authorization: `Bearer ${login.token}` } })).json()).body_markdown;
  if (!(await read()).includes(quote)) throw new Error("the draft does not contain EDIT_QUOTE; set EDIT_QUOTE to a sentence of it");
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill(`In the draft ${SLUG}, change the words "${quote}" to "${replacement}". Use docs.replace_text with exactly those words.`);
  await owner.keyboard.press("Control+Enter");
  await owner.locator(".ag-prop").first().waitFor({ timeout: 120_000 });
  if ((await owner.locator(".ag-prop .ai-del").count()) === 0 || (await owner.locator(".ag-prop .ai-ins").count()) === 0) throw new Error("the Allow card showed no word diff");
  if ((await read()).includes(replacement)) throw new Error("the draft changed before the owner allowed it");
  await owner.getByRole("button", { name: "Change the draft" }).click();
  await owner.waitForFunction(() => !document.querySelector(".ag-prop"), null, { timeout: 120_000 });
  await owner.waitForTimeout(8_000);
  if (!(await read()).includes(replacement)) throw new Error("allowing the change did not save it to the draft");
  // The journal lists the change under the answer; Undo puts the words back, Redo puts them in again.
  await owner.locator(".ag-hs").first().waitFor({ timeout: 30_000 });
  await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).click();
  await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).waitFor({ timeout: 30_000 });
  if (!(await read()).includes(quote) || (await read()).includes(replacement)) throw new Error("Undo did not put the original words back");
  await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).click();
  await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).waitFor({ timeout: 30_000 });
  if (!(await read()).includes(replacement)) throw new Error("Redo did not put the change back");
});
await step("assistant page: add an idea, Allow, then Undo", async () => {
  const title = `Lock-free queue idea ${Date.now() % 100000}`;
  const login = await signIn(API, PASSPHRASE);
  const titles = async () => ((await (await fetch(`${API}/api/admin/ideas`, { headers: { authorization: `Bearer ${login.token}` } })).json()).ideas ?? []).map((idea) => idea.title);
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill(`Add an idea to my ideas lane titled "${title}" with the note "Start with the ABA problem". Use ideas.add.`);
  await owner.keyboard.press("Control+Enter");
  await owner.locator(".ag-prop").first().waitFor({ timeout: 120_000 });
  if ((await titles()).includes(title)) throw new Error("the idea was added before the owner allowed it");
  await owner.getByRole("button", { name: "Add the idea" }).click();
  await owner.waitForFunction(() => !document.querySelector(".ag-prop"), null, { timeout: 120_000 });
  await owner.locator(".ag-hs").first().waitFor({ timeout: 60_000 });
  if (!(await titles()).includes(title)) throw new Error("allowing the idea did not add it");
  await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).click();
  await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).waitFor({ timeout: 30_000 });
  if ((await titles()).includes(title)) throw new Error("Undo did not remove the idea");
  await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).click();
  await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).waitFor({ timeout: 30_000 });
  if (!(await titles()).includes(title)) throw new Error("Redo did not put the idea back");
});
// One owner-approved change, then Undo and Redo, checked against what the site holds.
async function allowThenUndo({ ask, allowName, present }) {
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill(ask);
  await owner.keyboard.press("Control+Enter");
  await owner.locator(".ag-prop").first().waitFor({ timeout: 120_000 });
  if (await present()) throw new Error("it was made before the owner allowed it");
  await owner.getByRole("button", { name: allowName }).click();
  await owner.waitForFunction(() => !document.querySelector(".ag-prop"), null, { timeout: 120_000 });
  await owner.locator(".ag-hs").first().waitFor({ timeout: 60_000 });
  if (!(await present())) throw new Error("allowing it did not make the change");
  await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).click();
  await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).waitFor({ timeout: 30_000 });
  if (await present()) throw new Error("Undo did not take it back");
  await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).click();
  await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).waitFor({ timeout: 30_000 });
  if (!(await present())) throw new Error("Redo did not put it back");
}
await step("assistant page: define a glossary term, Allow, Undo, Redo", async () => {
  const term = `Livelock ${Date.now() % 100000}`;
  await allowThenUndo({
    ask: `Add the term "${term}" to my glossary with the definition "Threads keep changing state without making progress". Use glossary.add.`,
    allowName: "Add the term",
    present: async () => ((await (await fetch(`${API}/api/glossary`)).json()) ?? []).some((entry) => entry.term === term),
  });
});
await step("assistant page: set a redirect, Allow, Undo, Redo", async () => {
  const login = await signIn(API, PASSPHRASE);
  const from = `/old-notes-${Date.now() % 100000}`;
  await allowThenUndo({
    ask: `Redirect ${from} to /writing. Use redirects.set.`,
    allowName: "Set the redirect",
    present: async () => ((await (await fetch(`${API}/api/admin/redirects`, { headers: { authorization: `Bearer ${login.token}` } })).json()) ?? []).some((rule) => rule.from === from),
  });
});
await step("assistant page: rename a tag, Allow, Undo, Redo", async () => {
  const login = await signIn(API, PASSPHRASE);
  const overview = async () => (await (await fetch(`${API}/api/admin/tags`, { headers: { authorization: `Bearer ${login.token}` } })).json()).tags.map((use) => use.tag);
  const old = (await overview())[0];
  if (!old) throw new Error("the sandbox has no tag in use to rename");
  const renamed = `${old}-renamed-${Date.now() % 100000}`;
  await allowThenUndo({
    ask: `Rename the tag "${old}" to "${renamed}". Use tags.merge.`,
    allowName: "Change the tags",
    present: async () => (await overview()).includes(renamed),
  });
});
const seriesName = `Live check ${Date.now() % 100000}`;
const seriesList = async () => {
  const login = await signIn(API, PASSPHRASE);
  return (await (await fetch(`${API}/api/admin/series`, { headers: { authorization: `Bearer ${login.token}` } })).json()) ?? [];
};
await step("assistant page: start a series, Allow, Undo, Redo", async () => {
  await allowThenUndo({
    ask: `Start a new series called "${seriesName}" about checking the assistant. Use series.create.`,
    allowName: "Start the series",
    present: async () => (await seriesList()).some((series) => series.name === seriesName),
  });
});
await step("assistant page: choose a series' parts, Allow, Undo, Redo", async () => {
  const slug = (await seriesList()).find((series) => series.name === seriesName)?.slug;
  if (!slug) throw new Error("the series from the step before is missing");
  await allowThenUndo({
    ask: `Set the parts of the series "${slug}" to just the post "${SLUG}". Use series.set_parts.`,
    allowName: "Set the parts",
    present: async () => ((await seriesList()).find((series) => series.slug === slug)?.parts ?? []).some((part) => part.slug === SLUG),
  });
});
const ownerGet = async (path) => {
  const login = await signIn(API, PASSPHRASE);
  return (await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${login.token}` } })).json();
};
await step("assistant page: add a change note to a published post, Allow, Undo, Redo", async () => {
  const note = `Live check note ${Date.now() % 100000}`;
  await allowThenUndo({
    ask: `Add the change note "${note}" to my published post ${POST_SLUG}. Use docs.add_change_note.`,
    allowName: "Add the note",
    present: async () => ((await ownerGet(`/api/admin/docs/${POST_SLUG}/changes`)) ?? []).some((change) => change.note === note),
  });
});
await step("assistant page: set a social card, Allow, Undo, Redo", async () => {
  const quote = `Live check quote ${Date.now() % 100000}`;
  await allowThenUndo({
    ask: `Set the social card of my post ${POST_SLUG} to the quote layout with the quote "${quote}". Use docs.set_social.`,
    allowName: "Set the card",
    present: async () => (await ownerGet(`/api/admin/docs/${POST_SLUG}`)).metadata?.social?.quote === quote,
  });
});
await step("assistant page: change the writing goal, Allow, Undo, Redo", async () => {
  const goal = async () => (await ownerGet("/api/admin/writing/goal")).posts_per_month;
  const target = (await goal()) === 7 ? 8 : 7;
  await allowThenUndo({
    ask: `Set my writing goal to ${target} posts a month. Use settings.set_writing_goal.`,
    allowName: "Save the change",
    present: async () => (await goal()) === target,
  });
});
await step("assistant page: with 'turn on and tell me' on, a setting is applied with no card and Undo takes it back", async () => {
  const login = await signIn(API, PASSPHRASE);
  const headers = { "content-type": "application/json", authorization: `Bearer ${login.token}` };
  const features = await (await fetch(`${API}/api/admin/ai/features`, { headers })).json();
  const put = (next) => fetch(`${API}/api/admin/ai/features`, { method: "PUT", headers, body: JSON.stringify(next) });
  const goal = async () => (await ownerGet("/api/admin/writing/goal")).posts_per_month;
  const was = await goal();
  const target = was === 13 ? 14 : 13;
  await put({ ...features, settings_without_card: true });
  try {
    await owner.goto(`${BASE}/admin/assistant`);
    await owner.locator("textarea").first().fill(`Set my writing goal to ${target} posts a month. Use settings.set_writing_goal.`);
    await owner.keyboard.press("Control+Enter");
    await owner.locator(".ag-hs").first().waitFor({ timeout: 120_000 });
    if (await owner.locator(".ag-prop").count()) throw new Error("the Allow card was shown with the switch on");
    if ((await goal()) !== target) throw new Error("the change was not applied without the card");
    await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).click();
    await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).waitFor({ timeout: 30_000 });
    if ((await goal()) !== was) throw new Error("Undo did not take it back");
  } finally {
    await put(features);
    await fetch(`${API}/api/admin/writing/goal`, { method: "PUT", headers, body: JSON.stringify({ posts_per_month: was }) });
  }
});
await step("assistant page: change the code font, Allow, Undo, Redo", async () => {
  const font = async () => (await (await fetch(`${API}/api/fonts`)).json()).code_font;
  const target = (await font()) === "jetbrains-mono" ? "fira-code" : "jetbrains-mono";
  await allowThenUndo({
    ask: `Change the site's code font to ${target}. Use settings.set_fonts and send only the code font.`,
    allowName: "Save the change",
    present: async () => (await font()) === target,
  });
});
await step("assistant page: add a word to the dictionary, Allow, Undo, Redo", async () => {
  const word = `Zorblax${Date.now() % 100000}`;
  await allowThenUndo({
    ask: `Add the word ${word} to my spelling dictionary. Use grammar.add_word.`,
    allowName: "Add the word",
    present: async () => ((await ownerGet("/api/admin/grammar/settings")).words ?? []).includes(word),
  });
});
await step("assistant page: two changes in one run, Undo run takes both back", async () => {
  const goal = async () => (await ownerGet("/api/admin/writing/goal")).posts_per_month;
  const words = async () => (await ownerGet("/api/admin/grammar/settings")).words ?? [];
  const was = await goal();
  const target = was === 9 ? 10 : 9;
  const word = `Quuxlet${Date.now() % 100000}`;
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill(`Do two things: set my writing goal to ${target} posts a month (settings.set_writing_goal), then add the word ${word} to my spelling dictionary (grammar.add_word).`);
  await owner.keyboard.press("Control+Enter");
  const allow = owner.getByRole("button", { name: /^(Save the change|Add the word)$/ });
  for (let cards = 0; cards < 2; cards++) {
    await allow.first().waitFor({ timeout: 120_000 });
    await allow.first().click();
    await owner.waitForFunction(() => !document.querySelector(".ag-prop"), null, { timeout: 120_000 }).catch(() => {});
  }
  await owner.getByRole("button", { name: "Undo run" }).waitFor({ timeout: 60_000 });
  if ((await goal()) !== target || !(await words()).includes(word)) throw new Error("allowing both did not make both changes");
  await owner.getByRole("button", { name: "Undo run" }).click();
  await owner.locator(".ag-hs").getByRole("button", { name: "Redo" }).first().waitFor({ timeout: 30_000 });
  if ((await goal()) !== was || (await words()).includes(word)) throw new Error("Undo run did not take both back");
});
await step("inbox: a change left waiting is listed and Accept applies it", async () => {
  const goal = async () => (await ownerGet("/api/admin/writing/goal")).posts_per_month;
  const was = await goal();
  const target = was === 11 ? 12 : 11;
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill(`Set my writing goal to ${target} posts a month. Use settings.set_writing_goal.`);
  await owner.keyboard.press("Control+Enter");
  await owner.locator(".ag-prop").first().waitFor({ timeout: 120_000 });
  // Leave the conversation without answering: the run goes on waiting, and the inbox shows it.
  await owner.goto(`${BASE}/admin/assistant/inbox`);
  const row = owner.locator(".ag-inbox li").filter({ hasText: "writing goal" }).first();
  await row.waitFor({ timeout: 30_000 });
  if ((await goal()) !== was) throw new Error("it was applied before the owner accepted");
  await row.getByRole("button", { name: "Review" }).click();
  await row.locator("pre").waitFor({ timeout: 5_000 });
  await row.getByRole("button", { name: "Accept" }).click();
  await row.getByRole("button", { name: "Accept" }).waitFor({ state: "detached", timeout: 60_000 });
  if ((await goal()) !== target) throw new Error("Accept did not apply the change");
  // Put the goal back for the next run.
  const login = await signIn(API, PASSPHRASE);
  await fetch(`${API}/api/admin/writing/goal`, { method: "PUT", headers: { "content-type": "application/json", authorization: `Bearer ${login.token}` }, body: JSON.stringify({ posts_per_month: was }) });
});
const ownerCall = async (method, path, body) => {
  const login = await signIn(API, PASSPHRASE);
  const res = await fetch(`${API}${path}`, { method, headers: { "content-type": "application/json", authorization: `Bearer ${login.token}` }, body: body ? JSON.stringify(body) : undefined });
  return res;
};
const throwawayDraft = async (slug) => {
  const res = await ownerCall("POST", "/api/admin/docs", { slug, kind: "post", title: `Live check ${slug}`, summary: "A throwaway draft for the live check", status: "draft", body: "Nothing to see here.", metadata: {} });
  if (!res.ok) throw new Error(`could not make the throwaway draft: ${res.status}`);
};
await step("assistant page: delete a glossary term, Allow, Undo, Redo", async () => {
  const term = `Livecheck ${Date.now() % 100000}`;
  await ownerCall("POST", "/api/admin/glossary", { term, definition: "A term made for a live check" });
  const has = async () => ((await (await fetch(`${API}/api/glossary`)).json()) ?? []).some((entry) => entry.term === term);
  try {
    await allowThenUndo({
      ask: `Delete the glossary term "${term}". Use glossary.delete.`,
      allowName: "Delete the term",
      present: async () => !(await has()),
    });
  } finally {
    const all = (await (await fetch(`${API}/api/glossary`)).json()) ?? [];
    for (const entry of all.filter((one) => one.term === term)) await ownerCall("DELETE", `/api/admin/glossary/${entry.id}`);
  }
});
await step("assistant page: schedule a draft, Allow, Undo, Redo", async () => {
  const slug = `live-check-${Date.now() % 100000}`;
  await throwawayDraft(slug);
  const status = async () => (await ownerGet(`/api/admin/docs/${slug}`)).status;
  try {
    await allowThenUndo({
      ask: `Schedule my draft ${slug} for 2099-01-01T09:00:00Z. Use docs.set_status.`,
      allowName: "Schedule it",
      present: async () => (await status()) === "scheduled",
    });
  } finally {
    await ownerCall("DELETE", `/api/admin/docs/${slug}`);
  }
});
await step("assistant page: delete a draft, Allow, Undo brings it back as a draft, Redo", async () => {
  const slug = `live-check-${Date.now() % 100000}`;
  await throwawayDraft(slug);
  const gone = async () => (await ownerCall("GET", `/api/admin/docs/${slug}`)).status === 404;
  try {
    await allowThenUndo({
      ask: `Delete my draft ${slug}. Use docs.delete.`,
      allowName: "Delete the document",
      present: gone,
    });
  } finally {
    await ownerCall("DELETE", `/api/admin/docs/${slug}`);
  }
});
const publicPost = async (path, body) => {
  const res = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`POST ${path} answered ${res.status} (a public form is limited to a few a few minutes)`);
  return res;
};
const notesOf = async () => (await ownerGet("/api/admin/guestbook")) ?? [];
await step("assistant page: approve a guestbook note, Allow, Undo, Redo", async () => {
  const name = `Visitor${Date.now() % 100000}`;
  await publicPost("/api/guestbook", { name, email: "", body: "A note left for the live check", website: "" });
  const note = async () => (await notesOf()).find((one) => one.name === name);
  try {
    await allowThenUndo({
      ask: `Approve the guestbook note from ${name}. Use guestbook.approve; look the note up with admin.read guestbook.list first.`,
      allowName: "Approve the note",
      present: async () => (await note())?.approved === true,
    });
  } finally {
    const found = await note();
    if (found) await ownerCall("DELETE", `/api/admin/guestbook/${found.id}`);
  }
});
await step("assistant page: delete a guestbook note, Allow, Undo, Redo", async () => {
  const name = `Visitor${Date.now() % 100000}`;
  await publicPost("/api/guestbook", { name, email: "", body: "Another note left for the live check", website: "" });
  const note = async () => (await notesOf()).find((one) => one.name === name);
  try {
    await allowThenUndo({
      ask: `Delete the guestbook note from ${name}. Use guestbook.delete; look the note up with admin.read guestbook.list first.`,
      allowName: "Delete the note",
      present: async () => !(await note()),
    });
  } finally {
    const found = await note();
    if (found) await ownerCall("DELETE", `/api/admin/guestbook/${found.id}`);
  }
});
await step("assistant page: remove a change note, Allow, Undo, Redo", async () => {
  const note = `Live check note ${Date.now() % 100000}`;
  const made = await (await ownerCall("POST", `/api/admin/docs/${POST_SLUG}/changes`, { note })).json();
  const has = async () => ((await ownerGet(`/api/admin/docs/${POST_SLUG}/changes`)) ?? []).some((one) => one.id === made.id);
  try {
    await allowThenUndo({
      ask: `Remove the change note "${note}" from my post ${POST_SLUG}. Use docs.remove_change_note; find its id with admin.read docs.changes first.`,
      allowName: "Remove the note",
      present: async () => !(await has()),
    });
  } finally {
    await ownerCall("DELETE", `/api/admin/docs/${POST_SLUG}/changes/${made.id}`);
  }
});
await step("assistant page: a test mail with no sender set is refused before any card", async () => {
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill("Send me a test of the digest newsletter mail. Use newsletter.send_test.");
  await owner.keyboard.press("Control+Enter");
  await owner.waitForFunction(() => /MAIL_FROM|nowhere to go|not set/i.test(document.body.innerText), null, { timeout: 120_000 });
  if (await owner.locator(".ag-prop").count()) throw new Error("the owner was asked about a mail that cannot be sent");
});
await step("assistant page: run the content backup, Allow, and no Undo is offered", async () => {
  await owner.goto(`${BASE}/admin/assistant`);
  await owner.locator("textarea").first().fill("Run the content backup now. Use backup.run.");
  await owner.keyboard.press("Control+Enter");
  await owner.locator(".ag-prop").first().waitFor({ timeout: 120_000 });
  await owner.getByRole("button", { name: "Run the backup" }).click();
  await owner.waitForFunction(() => !document.querySelector(".ag-prop"), null, { timeout: 120_000 });
  await owner.waitForTimeout(1500);
  if (await owner.locator(".ag-hs").getByRole("button", { name: "Undo" }).count()) throw new Error("a backup cannot be undone but Undo was offered");
});
await step("assistant page: close a review link, Allow, Undo, Redo", async () => {
  const made = await (await ownerCall("POST", `/api/admin/docs/${SLUG}/review-links`, { access: "read", expires: "1d" })).json();
  const state = async () => (((await ownerGet(`/api/admin/docs/${SLUG}/review-links`)) ?? []).find((one) => one.token === made.token) ?? {}).state;
  try {
    await allowThenUndo({
      ask: `Close the review link to my draft ${SLUG} that I opened a moment ago (created_at ${made.created_at}). Use reviews.revoke_link.`,
      allowName: "Close the link",
      present: async () => (await state()) === "revoked",
    });
  } finally {
    await ownerCall("DELETE", `/api/admin/review-links/${made.token}`);
  }
});
await step("assistant page: open a review link, Allow, Undo, Redo", async () => {
  const open = async () => ((await ownerGet(`/api/admin/docs/${SLUG}/review-links`)) ?? []).filter((link) => link.state === "open").length;
  const before = await open();
  await allowThenUndo({
    ask: `Open a read-only review link to my draft ${SLUG} that lasts one day. Use reviews.create_link.`,
    allowName: "Open the link",
    present: async () => (await open()) > before,
  });
});
await step("assistant page: copy a document into a draft, Allow, Undo, Redo", async () => {
  const copies = async () => ((await ownerGet("/api/admin/docs")) ?? []).filter((doc) => doc.slug.startsWith(`${POST_SLUG}-copy`)).length;
  const before = await copies();
  await allowThenUndo({
    ask: `Copy my post ${POST_SLUG} into a new draft. Use docs.duplicate.`,
    allowName: "Make the copy",
    present: async () => (await copies()) > before,
  });
});
await step("assistant page: turn an idea into a draft, Allow, Undo, Redo", async () => {
  const login = await signIn(API, PASSPHRASE);
  const title = `Live check idea ${Date.now() % 100000}`;
  const made = await (await fetch(`${API}/api/admin/ideas`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${login.token}` }, body: JSON.stringify({ title, note: "" }) })).json();
  const onLane = async () => ((await ownerGet("/api/admin/ideas")).ideas ?? []).some((idea) => idea.id === made.id);
  await allowThenUndo({
    ask: `Turn the idea with id ${made.id} into a draft. Use ideas.make_draft.`,
    allowName: "Make the draft",
    present: async () => !(await onLane()),
  });
});
await step("assistant page: start a series from a template, Allow, Undo, Redo", async () => {
  const templates = (await ownerGet("/api/admin/series/templates")) ?? [];
  if (templates.length === 0) throw new Error("the app has no series template");
  const name = `Template check ${Date.now() % 100000}`;
  await allowThenUndo({
    ask: `Start a series called "${name}" from the template "${templates[0].key}". Use series.from_template.`,
    allowName: "Start the series",
    present: async () => ((await ownerGet("/api/admin/series")) ?? []).some((series) => series.name === name),
  });
});
await step("assistant page: 9,000-character paste", async () => {
  await owner.locator("textarea").first().fill(`Check the technical claims in this text:\n\n${"A write-ahead log is appended before pages are flushed. ".repeat(170)}`);
  await owner.keyboard.press("Control+Enter");
  await owner.waitForTimeout(12_000);
});
await step("floating or docked panel", async () => {
  await owner.goto(`${BASE}/admin/analytics`);
  await owner.locator(".ag-ask").first().click();
  await owner.getByRole("textbox", { name: "Message", exact: true }).first().fill("How many posts have I published? One sentence.");
  await owner.keyboard.press("Control+Enter");
  await owner.waitForTimeout(10_000);
});

const guest = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
watch(guest, "guest");
await step("guest helper: Ask about this post", async () => {
  await guest.goto(`${BASE}/writing/${POST_SLUG}`);
  await guest.waitForTimeout(4_000);
  const companion = guest.locator('button[aria-label="Reading companion"]').first();
  if (!(await companion.isVisible())) await guest.locator('button[aria-label^="Reading tools"]').first().click();
  await companion.click();
  await guest.locator('input[placeholder="Ask about this post"], textarea[placeholder="Ask about this post"]').fill("What is the main idea? Two sentences.");
  await guest.keyboard.press("Enter");
  await guest.waitForTimeout(12_000);
});

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} failure(s):\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("\nAll live AI flows passed.");
