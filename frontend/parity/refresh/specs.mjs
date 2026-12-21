/**
 * The refresh boards' tiles and where the app draws them. Each lane adds a spec in the same change that builds the tile.
 *
 * {
 *   id: "M278",                       the plan item in the tile's tag on the board (`M278 · one proposal card`)
 *   name: "Proposal card",
 *   board: "Refresh28-Agentic-cards", the board file in docs/redesign, without `.dc.html`
 *   boardStage: ".mx7-new",           optional: the board's part by selector, for a board that draws it outside a tagged `.mx3-t` tile
 *   boardNth: 2,                      optional: which visible match of `boardStage` (boards with several of one kind, such as 1 to 4)
 *   boardRoot: ".mx10-pc",            the part of the tile to compare (omit for the whole stage)
 *   board_setup: async (page, root) => {},   optional: put the board's tile in a state (hover, open) first
 *   viewport: { width: 390, height: 844 },
 *   app: {
 *     route: "/admin",                the page that holds it (or `url` for a full address)
 *     auth: true,                     sign in first (PARITY_PASSPHRASE)
 *     setup: async (page) => {},      optional: seed or open the state the tile draws
 *     root: "[data-tile=proposal]",   the element to compare; give the component a stable data attribute
 *   },
 *   text: "exact",                    "exact" (copy must match) or "ignore" (data-driven tiles: items are paired by kind)
 *   tolerancePx: 1.5,                 slack on positions and sizes
 *   maxPixelRatio: 0.01,              share of pixels allowed to differ
 *   ignoreStyle: [],                  computed properties to leave out, with a reason in a comment
 * }
 */
import { deflateSync as zlibSync } from "node:zlib";

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

/** Data-driven tiles: the board shows sample posts, the app the seeded ones, so copy is paired by kind. */
const SAMPLE = { text: "ignore", maxPixelRatio: 0.35 };

/** The Library suggestion card with AI on: the fake gate and brief keep it the same on every run. */
async function showSuggestion(page) {
  await page.route("**/api/admin/ai/availability", (route) =>
    route.fulfill({ json: { model: "test", monthly_cap_cents: 1000, spent_cents: 0, features: [{ feature: "brief", state: "ready" }] } }));
  await page.route("**/api/admin/library/brief", (route) =>
    route.fulfill({ json: { cards: [
      { title: "Write a queue follow-up", tag: "gap", text: "\"Writing a lock-free queue from scratch\" is your most read post (6 views this week) and has no part 2 yet.", action: "Start a draft", slug: null },
      { title: "Refresh an old post", tag: "stale", text: "Hazard pointers has not changed in a year.", action: "Open it", slug: "x" },
      { title: "Link two posts", tag: "ready", text: "Epochs and Hazard pointers cover the same ground.", action: "Open it", slug: "y" },
    ] } }));
  await page.reload({ waitUntil: "load" });
  // The board draws the card in a fixed 620 px column; in the app it fills the centre column.
  await page.addStyleTag({ content: "[data-tile=library-suggestion]{width:620px}" });
}

/** Puts the words the board draws into the app's data-driven tiles, so the comparison is about the design and not the library's contents. */
async function seedBoardWords(page) {
  await page.evaluate(() => {
    const week = document.querySelector("[data-tile=library-week]");
    if (week) {
      const rows = week.querySelectorAll(".r");
      const words = [["2 published", "1.9k reads"], ["1 draft in progress", "Memory ordering"]];
      rows.forEach((row, i) => { const [text, small] = words[i] ?? []; if (!text) return; row.childNodes[1].textContent = text; row.querySelector("small").textContent = small; });
      const range = week.querySelector(".h span:last-child");
      if (range) range.textContent = "Dec 14–20";
    }
    const row = document.querySelector("[data-tile=library-row]");
    if (row) {
      row.querySelector("b").textContent = "Memory ordering in practice";
      row.querySelector(".n").textContent = "2 h";
    }
  });
}


/** The reader's cards on board 24 and 26 open on hover; the post is a seeded one with a link to another post, so the title and meta are its own. */
const READER_POST = "/writing/consistent-hashing-virtual-nodes";
const hoverCard = (selector, tile) => async (page) => {
  await page.waitForSelector(".px", { timeout: 60_000 });
  await page.waitForTimeout(1200);
  const target = page.locator(selector).first();
  await target.scrollIntoViewIfNeeded();
  await page.waitForTimeout(900); // the page scrolls smoothly, and a scroll closes the card
  const box = await target.boundingBox();
  await page.mouse.move(box.x + 4, box.y + 4);
  await page.waitForSelector(`[data-tile=${tile}]`);
  await page.waitForTimeout(400);
};
/** The card for a post the reader has finished, with the board's words: the same markup the app draws, so the comparison is about the design. */
const linkCardWithBoardWords = async (page) => {
  await hoverCard('.px a[href^="/writing/"]', "link-card")(page);
  await page.evaluate(() => {
    const card = document.querySelector("[data-tile=link-card]");
    card.querySelector("b").textContent = "The ABA problem, step by step";
    card.querySelector(".hc-meta").innerHTML = 'Rust · 9 min · <span class="k-status" data-tone="good">Read</span>';
  });
};

/** Board 24's glossary card (M144): one defined term, and a wiki page of the same name, so the card offers "Open in wiki". */
const glossaryCard = async (page) => {
  await page.route("**/api/glossary", (route) => route.fulfill({ json: [{ id: "t1", term: "virtual nodes", definition: "Each reader sees a snapshot; a write makes a new row version.", used_in: 1 }] }));
  await page.route("**/api/search/index", (route) => route.fulfill({ json: { code_blocks: 0, documents: [{ slug: "vn", kind: "wiki", href: "/wiki/db/vn", title: "virtual nodes", summary: null, reading_min: 3, date: null, topic: "distributed", tags: [] }] } }));
  await page.reload({ waitUntil: "load" });
  await hoverCard(".gl-term", "glossary-card")(page);
};

const REFRESH21 = "Refresh21-Editor-panel-phone";
const EDITOR_ROUTE = "/admin/edit/how-the-assistant-works";
const EDITOR_PHONE = { width: 390, height: 700 };
/** A frame of board 21 or 9 is a labelled phone, not a tagged tile; this finds the part of it by the frame's label. */
const frame = (label, part) => `.mx-lab:has(b:text-is("${label}")) ${part}`;
const openPhoneSheet = (tab, full = false) => async (page) => {
  await page.waitForSelector(".ed-ws .ProseMirror", { timeout: 60_000 });
  await page.click(`.ed-mbar button:nth-child(${tab})`);
  if (full) await page.click(".ed-msh .grab");
};
/** The owner has the assistant on, and the jobs the board draws: one running, two waiting for an answer, one done. */
async function seedAssistant(page, { open, waiting = true, extraWaiting = [] }) {
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  await page.route("**/api/admin/ai/features", (route) =>
    route.fulfill({ json: { features: [{ feature: "agent", on: true }], monthly_cap_cents: 1000, selection_only: false, guest_per_ip_per_hour: 5, journal_keep_days: 30, setting_changes_per_day: 5, settings_without_card: false } }));
  await page.route("**/api/admin/agent/jobs", (route) =>
    route.fulfill({ json: {
      running: [{ run: "r1", thread: "t1", title: "Check all links", note: "3 broken so far, in 2 posts.", done: 142, total: 310, steps: 4, paused: false }],
      needs_you: [...extraWaiting, ...(!waiting ? [] : [
        { run: "r2", call: "c2", tool: "memory.remember", args: { text: "Summary for \"Reclaiming memory\"" }, asked_at: ago(3), thread: "t2" },
        { run: "r3", call: "c3", tool: "memory.remember", args: { text: "Related posts for 3 drafts" }, asked_at: ago(4), thread: "t3" },
      ])],
      recent: [{ run: "r4", thread: "t4", title: "Alt text for 4 images", ending: "finished", summary: "Applied after you accepted.", ended_at: ago(2) }],
    } }));
  if (open === "dock") await page.evaluate(() => localStorage.setItem("genuine:assistant.dock", "open"));
  await page.reload({ waitUntil: "load" });
  if (open === "tray") await page.locator(".ag-jobs").first().click();
}

/** Opens the panel and sends the board's message; the stream is a fixed one so the run card and the proposal look the same every time. */
async function askInPanel(page) {
  const replace = { slug: "reclaiming-memory", quote: "Epoch based reclamation.", replacement: "Epoch-based reclamation without a GC, and the two bugs it hides." };
  await seedAssistant(page, { open: "dock", waiting: false, extraWaiting: [{ run: "r7", call: "c3", tool: "docs.replace_text", args: replace, asked_at: new Date().toISOString(), thread: "tt" }] });
  const frames = [
    { t: "started", run: "r7", contract: "0.5.0" },
    { t: "effect", effect: { effect: "run_tool", call: { id: "c1", tool: "docs.get", args: { slug: "reclaiming-memory" } }, site: "server" } },
    { t: "tool_done", call: "c1", ok: true, ms: 14 },
    { t: "effect", effect: { effect: "run_tool", call: { id: "c2", tool: "docs.review_links", args: { slug: "reclaiming-memory" } }, site: "server" } },
    { t: "tool_done", call: "c2", ok: true, ms: 8 },
    { t: "finished", run: { id: "r7", state: { state: "done" }, steps: 2, usage: { input_tokens: 1000, output_tokens: 200, cost_micros: 0 } } },
  ];
  await page.route("**/api/admin/agent/runs", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({ status: 200, headers: { "content-type": "application/x-ndjson", "x-thread-id": "tt" }, body: frames.map((frame) => JSON.stringify(frame)).join("\n") + "\n" })
      : route.continue());
  await page.locator('.ag-dk [aria-label="Message"]').fill("Draft a summary for the selected post.");
  await page.keyboard.press("Enter");
  await page.waitForSelector(".ag-dk .ag-pd");
}

const REFRESH33 = "Refresh33-More-components";

/** A small gradient PNG, built here so the tile needs no fixture file. */
function gradientPng(width = 160, height = 90) {
  const crc = (buffer) => {
    let value = ~0;
    for (const byte of buffer) { value ^= byte; for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (0xedb88320 & -(value & 1)); }
    return ~value >>> 0;
  };
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rows.set([91 + (110 * x) / width, 127 + (40 * y) / height, 166 - (70 * x) / width], y * (width * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", zlibSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

async function uploadCover(page) {
  await editorReady(page);
  await page.getByPlaceholder(/Search the \d+ sections/).first().fill("cover");
  await page.locator("input[type=file][accept*=image]").first().setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: gradientPng() });
  await page.waitForSelector("[data-tile=editor-cover-focus]");
  const main = page.locator(".ed-focus-main");
  const box = await main.boundingBox();
  await page.mouse.click(box.x + box.width * 0.62, box.y + box.height * 0.42);
}

/** Gives the open editor a token that ends `inMs` from now (the page only reads its `exp`), so the session strip or sheet shows. */
function endSessionIn(inMs) {
  return async (page) => {
    await editorReady(page);
    await page.evaluate((ms) => {
      const encode = (value) => btoa(JSON.stringify(value)).replace(/=+$/, "");
      localStorage.setItem("folio_token", `${encode({ alg: "HS256" })}.${encode({ sub: "parity", exp: Math.floor((Date.now() + ms) / 1000) })}.x`);
      window.dispatchEvent(new Event("auth-change"));
    }, inMs);
  };
}

const REFRESH30 = "Refresh30-Editor-panels";
const EDITOR_DESKTOP = { width: 1440, height: 900 };
const editorReady = async (page) => page.waitForSelector(".ed-ws .ProseMirror", { timeout: 60_000 });

/** The Inbox with four waiting changes, opened as a deck (M279, M280). */
async function openDeck(page) {
  const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
  const waiting = [
    { run: "r1", call: "c1", tool: "docs.replace_text", args: { slug: "reclaiming-memory", quote: "Some notes on memory reclamation", replacement: "Reclaiming memory: hazard pointers vs epochs" }, asked_at: ago(4) },
    { run: "r2", call: "c2", tool: "tags.add", args: { name: "atomics" }, asked_at: ago(9) },
    { run: "r3", call: "c3", tool: "redirects.add", args: { from: "/old", to: "/new" }, asked_at: ago(30) },
    { run: "r4", call: "c4", tool: "settings.set_theme", args: {}, asked_at: ago(60) },
  ];
  await page.route("**/api/admin/ai/features", (route) =>
    route.fulfill({ json: { features: [{ feature: "agent", on: true }], monthly_cap_cents: 1000, selection_only: false, guest_per_ip_per_hour: 5, journal_keep_days: 30, setting_changes_per_day: 5, settings_without_card: false } }));
  await page.route("**/api/admin/agent/jobs", (route) => route.fulfill({ json: { running: [], needs_you: waiting.map((w) => ({ ...w, thread: "0f8fad5b-d9cb-469f-a165-70867728950e" })), recent: [] } }));
  await page.route("**/api/admin/agent/inbox", (route) => route.fulfill({ json: waiting }));
  await page.goto(new URL("/admin/assistant/inbox", page.url()).href, { waitUntil: "load" });
  await page.getByRole("button", { name: /Review one by one/ }).click();
  await page.waitForSelector("[data-tile=review-deck]");
  // The board draws the stack in a 240px tile; the app's is as wide as its column.
  await page.addStyleTag({ content: "[data-tile=review-deck]{width:240px!important}" });
}

/** The tray with the running job's hand-off card open (M288). */
async function openHandoff(page) {
  await seedAssistant(page, { open: "tray", waiting: false });
  await page.getByRole("button", { name: "Hand off" }).click();
  await page.waitForSelector("[data-tile=handoff]");
  // The board's card is 280px wide; the app's fills the tray.
  await page.addStyleTag({ content: "[data-tile=handoff]{width:280px!important;box-sizing:border-box}" });
}

/** The assistant answers "ready" before the page asks, so the entry card is there when the editor is. */
async function startPostReady(page) {
  await assistantOn(page);
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("[data-tile=start-post-entry]", { timeout: 60_000 });
}

/** A post with the reading companion switched on, scrolled to the "Ask this post" card (M287). */
async function showAskPost(page) {
  await page.route("**/api/agent/guest/status", (route) => route.fulfill({ json: { state: "ready" } }));
  await page.goto(new URL("/writing/lru-cache-arena-not-rc-refcell", page.url()).href, { waitUntil: "load" });
  await page.locator("[data-tile=ask-post]").scrollIntoViewIfNeeded();
  // The board draws the card in a 280px tile; the app's sits in the reading column.
  await page.addStyleTag({ content: "[data-tile=ask-post]{width:280px!important;box-sizing:border-box}" });
}

/** The board draws the card in a 284px tile; the app's fills the ideas lane, which is wider. */
async function sizeGhost(page) {
  await page.locator(".ag-ghost").first().waitFor();
  await page.addStyleTag({ content: ".ag-ghost{width:284px!important;box-sizing:border-box}" });
}

/** The board draws the live cards in a 284px tile; the app's sit in the home's right column, which is wider. */
async function sizePins(page) {
  await page.locator(".ag-pins").first().waitFor();
  await page.addStyleTag({ content: ".ag-pins{width:284px!important;box-sizing:border-box}" });
}

/** Select anything and split into a series (docs/redesign/EditorAssist.dc.html): the assistant is on, and its replies are the board's words. */
const EDITOR_ASSIST = "EditorAssist";
const NEW_POST = "/admin/new";
const wordsOf = (count, tag) => Array.from({ length: count }, (_, i) => `${tag}${i}`).join(" ");
async function assistantOn(page) {
  await page.route("**/api/admin/ai/availability", (route) =>
    route.fulfill({ json: { model: "test", monthly_cap_cents: 1000, spent_cents: 0, features: ["rewrite", "continue", "compose", "agent"].map((feature) => ({ feature, state: "ready" })) } }));
  await page.route("**/api/admin/ai/split", (route) => {
    const parts = JSON.parse(route.request().postData() ?? "{}").parts ?? [];
    const named = [["Why locks exist", "The problem of shared state, and the two shapes of answer."], ["Mutex and RwLock", "What part 1 set up, in two sentences."], ["Atomics and what to pick", "The two lock kinds from part 2."]];
    route.fulfill({ json: { parts: parts.map((_, i) => ({ title: named[i][0], recap: named[i][1] })) } });
  });
  await page.waitForSelector(".ed-ws .ProseMirror", { timeout: 60_000 });
  await page.waitForTimeout(1500);
}
const setBody = (page, blocks) => page.evaluate((nodes) => document.querySelector(".ProseMirror").editor.commands.setContent({ type: "doc", content: nodes }), blocks);
const paragraph = (text) => ({ type: "paragraph", content: [{ type: "text", text }] });
const heading = (text) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
/** A post of the board's three parts, then the card's own button; the board draws the card 233 px wide, so the app's is made the same. */
const splitCard = (finish) => async (page) => {
  await assistantOn(page);
  await setBody(page, [paragraph(wordsOf(1300, "o")), heading("Mutex"), paragraph(wordsOf(1500, "m")), heading("Atomics"), paragraph(wordsOf(1350, "a"))]);
  await page.click('[role=tab]:has-text("Checks")');
  await page.addStyleTag({ content: "[data-tile=editor-split-card]{width:233px}" });
  await finish(page);
};
const proposal = async (page) => {
  await page.click('[data-tile=editor-split-card] button:has-text("Look for parts")');
  await page.waitForSelector(".ed-part");
};

export const TILES = [
  {
    id: "M283",
    name: "Live pinned cards",
    board: "Refresh28-Agentic-cards",
    boardRoot: "div[style*='grid-template-columns:1fr 1fr']",
    viewport: DESKTOP,
    app: { route: "/admin", auth: true, setup: sizePins, root: ".ag-pins" },
    // Known differences: the numbers and the pins are the sandbox's own (the board draws 3, 2 and 1,284), the card that ends the grid
    // says "pick from list" where the board says "from Ask or ⌘K" (the app pins the site's own counts, not an answer from Ask), and a card on a schedule says
    // "ran just now" or "ran 2 h ago" where the board writes "daily · 9:00" (the app has no time of day to quote: it counts a day after the last count).
    text: "ignore",
    ignoreExtra: true,
    tolerancePx: 8,
    maxPixelRatio: 0.3,
  },
  {
    id: "M284",
    name: "Ghost card",
    board: "Refresh28-Agentic-cards",
    boardRoot: ".mx10-gh",
    viewport: DESKTOP,
    app: { route: "/admin/calendar", auth: true, setup: sizeGhost, root: ".ag-ghost" },
    // Known differences: the app's line names the real count of readers who asked, and its title is the question as they typed it.
    text: "ignore",
    ignoreExtra: true,
    tolerancePx: 8,
    maxPixelRatio: 0.3,
  },
  {
    id: "M287",
    name: "Ask this post",
    board: "Refresh28-Agentic-cards",
    boardRoot: ".mx10-pc",
    viewport: DESKTOP,
    app: { route: "/", setup: showAskPost, root: "[data-tile=ask-post]" },
    // Known differences: the board's starters name the post ("Why not epochs?"); the app has no per-post questions, so it offers two
    // that fit any post, and they are buttons where the board draws spans. "Ask this series" (series page) and "Make me a path" (Discover) use the same card, so only the post's is measured.
    text: "ignore",
    ignoreExtra: true,
    tolerancePx: 8,
    maxPixelRatio: 0.3,
  },
  {
    id: "M279",
    name: "Review deck",
    board: "Refresh28-Agentic-cards",
    boardRoot: ".q279 .c1",
    viewport: DESKTOP,
    app: { route: "/admin/assistant/inbox", auth: true, setup: openDeck, root: "[data-tile=review-deck]" },
    // Known differences: the board's stack is a fixed 240px animation with the swipe stamp; the app's is 360px, its top card also carries
    // the proposal's before and after and "Why?" (M280), and its three answers are buttons under the stack.
    text: "ignore",
    ignoreExtra: true,
    tolerancePx: 8,
    maxPixelRatio: 0.3,
  },
  {
    id: "M280",
    name: "Flip for why",
    board: "Refresh28-Agentic-cards",
    boardRoot: ".q280 .mx10-pc.f",
    viewport: DESKTOP,
    app: { route: "/admin/assistant/inbox", auth: true, setup: openDeck, root: ".ag-rd-card.top" },
    // The board's front is an Analytics insight; the app's is a proposal, so the words and the number of lines differ.
    text: "ignore",
    ignoreExtra: true,
    tolerancePx: 8,
    maxPixelRatio: 0.3,
  },
  {
    id: "M288",
    name: "Hand-off card",
    board: "Refresh28-Agentic-cards",
    boardRoot: ".mx10-pc",
    viewport: DESKTOP,
    app: { route: "/admin", auth: true, setup: openHandoff, root: "[data-tile=handoff]" },
    // Known differences: the board's code is a 34px picture; the app's is a real one at 112px so a phone can scan it. The board says
    // "on 2 devices" and has an "Open on desktop" button; the app knows no device count, and offers the system share sheet where there is one.
    text: "ignore",
    ignoreExtra: true,
    tolerancePx: 12,
    maxPixelRatio: 0.4,
  },
  {
    id: "M300",
    name: "Library area bar",
    board: "Refresh29-Outside-the-box",
    boardRoot: ".mx10-bar",
    viewport: { width: 1440, height: 900 },
    app: { route: "/admin", auth: true, setup: async (page) => { await page.waitForSelector("[data-tile=library-bar]"); }, root: "[data-tile=library-bar]" },
    text: "ignore", // the totals come from the library
    // The board's stage is a 64px strip with 16px padding; the app's row sits in the header's second tier, which owns both. The board also draws
    // the live parts that need data the app only has sometimes: the waiting badge (guestbook notes to approve), the Wiki's working mark (M304, no
    // signal exists yet).
    board_setup: async (page) => {
      await page.addStyleTag({ content: ".mx3-st{height:44px!important}.mx10-bar{padding:0!important;width:1400px;inset:0 auto 0 0!important}.mx10-wk,.mx10-bt em.hot{display:none!important}" });
      // The board draws each pill as a span and the app as a link; make them the same kind so they pair.
      await page.evaluate(() => document.querySelectorAll(".mx10-bt").forEach((pill) => {
        const link = document.createElement(pill.classList.contains("more") ? "button" : "a"); link.className = pill.className; link.innerHTML = pill.innerHTML; if (link.tagName === "A") link.href = "#"; pill.replaceWith(link);
      }));
    },
    ignoreStyle: ["backgroundColor", "boxShadow", "color", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor"], // the icon takes the pill's colour on the board and its own dim colour in the app (same stroke); the selected pill's fill is the sliding thumb behind the link in the app
    tolerancePx: 3,
    maxPixelRatio: 0.08,
  },
  {
    id: "M141",
    name: "Library suggestion card",
    board: "Refresh23-Library-suggestion",
    boardStage: ".mx7-new",
    viewport: { width: 1440, height: 900 },
    app: { route: "/admin", auth: true, setup: showSuggestion, root: "[data-tile=library-suggestion]" },
    board_setup: async (page) => { await page.addStyleTag({ content: ".mx7-tip{display:none!important}" }); }, // the app shows its tooltip on hover only
    ignoreStyle: ["textAlign", "letterSpacing", "textTransform"], // button vs span defaults on the icon and buttons; nothing visible
    ignoreExtra: true, // the board draws the ↻ as a span, the app as the button around the same svg
    tolerancePx: 6, // the board's card is 1.5px taller in its header and buttons row from its own line boxes
    maxPixelRatio: 0.08,
  },
  {
    id: "M52",
    name: "Library on phone: This week card",
    board: "Refresh13-Library-phone",
    boardStage: ".mx2-week",
    viewport: { width: 390, height: 844 },
    app: { route: "/admin", auth: true, setup: async (page) => { await page.waitForSelector("[data-tile=library-week]"); await seedBoardWords(page); }, root: "[data-tile=library-week]" },
    text: "ignore", // the figures come from the library
    tolerancePx: 6,
    maxPixelRatio: 0.2,
  },
  {
    id: "M52b",
    name: "Library on phone: a row",
    board: "Refresh13-Library-phone",
    boardStage: ".mx2-r",
    viewport: { width: 390, height: 844 },
    app: { route: "/admin", auth: true, setup: async (page) => { await page.waitForSelector("[data-tile=library-row]"); await seedBoardWords(page); }, root: "[data-tile=library-row]" },
    ignoreExtra: true, // the whole row is the link; the board draws a div
    text: "ignore",
    tolerancePx: 6,
    maxPixelRatio: 0.3,
  },
  {
    id: "M52c",
    name: "Library on phone: search field",
    board: "Refresh13-Library-phone",
    boardStage: ".mx13-search",
    viewport: { width: 390, height: 844 },
    app: { route: "/admin", auth: true, root: "[data-tile=library-search]" },
    text: "ignore", // the board draws the placeholder as text; the app's is an input
    ignoreExtra: true,
    tolerancePx: 4,
    maxPixelRatio: 0.1,
  },
  {
    id: "M223",
    name: "Settings save bar",
    board: "Refresh27-Settings-analytics",
    boardStage: ".mx8-save",
    viewport: { width: 1440, height: 900 },
    app: {
      route: "/admin/settings/site",
      auth: true,
      setup: async (page) => {
        await page.fill("#site-name-input", "Genuine.dev");
        await page.fill("#site-tagline-input", "Systems, slowly");
        await page.waitForSelector("[data-tile=save-bar]");
        // The board draws the bar in a 320px tile; in the app it fills the content column.
        await page.addStyleTag({ content: "[data-tile=save-bar]{width:320px}" });
      },
      root: "[data-tile=save-bar]",
    },
    // The board draws the bar over the fields behind it; the part under test is the bar.
    board_setup: async (page) => { await page.addStyleTag({ content: ".mx8-save{position:static!important;width:320px;box-sizing:border-box}.mx8-in{display:none!important}" }); },
    ignoreStyle: ["textAlign"], // the board draws the fix as a span, the app as a button // button vs span defaults; nothing visible
    ignoreExtra: true, // the app adds a visually hidden copy of the count for screen readers
    tolerancePx: 2,
    maxPixelRatio: 0.02, // the black shadow's edge blends differently over the light page
  },
  {
    id: "M110",
    name: "Editor phone: the bar above the keyboard toolbar",
    board: REFRESH21,
    boardStage: frame("Proposed · the bar", ".mx5-eb"),
    viewport: EDITOR_PHONE,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-phone-bar]", setup: async (page) => page.waitForSelector(".ed-mbar", { timeout: 60_000 }) },
    // The Checks count is the open document's own.
    text: "ignore",
  },
  {
    id: "M110-checks",
    name: "Editor phone: Checks sheet at half height",
    board: REFRESH21,
    boardStage: frame("Proposed · Checks, half height", ".mx5-sh"),
    viewport: EDITOR_PHONE,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-phone-sheet]", setup: openPhoneSheet(2) },
    // The cards are the open document's own checks, not the board's sample text.
    text: "ignore",
    maxPixelRatio: 0.6,
  },
  {
    id: "M110-details",
    name: "Editor phone: Details sheet at full height",
    board: REFRESH21,
    boardStage: frame("Proposed · Details, full height", ".mx5-sh"),
    viewport: EDITOR_PHONE,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-phone-sheet]", setup: openPhoneSheet(3, true) },
    text: "ignore",
    maxPixelRatio: 0.6,
  },
  {
    id: "M100",
    name: "Jobs tray",
    board: "Refresh16-Assistant-desktop",
    boardStage: ".mx2-tray",
    viewport: { width: 1440, height: 900 },
    app: { route: "/admin", auth: true, setup: (page) => seedAssistant(page, { open: "tray" }), root: "[data-tile=jobs-tray]" },
    // The running job draws [Pause][Stop] as the board does (ADR-132).
    text: "ignore", // the job titles come from the owner's runs; the figures and layout are what the tile is about
    tolerancePx: 3,
    maxPixelRatio: 0.1,
  },
  {
    id: "M99",
    name: "Docked assistant panel",
    board: "Refresh16-Assistant-desktop",
    boardStage: ".mx2-panel",
    viewport: { width: 1440, height: 807 }, // the panel runs from under the header (103px) to the bottom; the board's is 704px
    app: { route: "/admin", auth: true, setup: askInPanel, root: "[data-tile=dock]" },
    // Known differences: "Looking at" names the page, not a selection, until the Library reports one (lane F); the board's
    // proposal says "verified" and Accept / Reject, the app's states what pressing does.
    text: "ignore", // the conversation, run and proposal are the owner's own
    ignoreExtra: true,
    tolerancePx: 8,
    maxPixelRatio: 0.2,
  },
  { id: "M21-series-index-card-phone", name: "Series index card, phone", board: "Refresh12-Series-phone", boardStage: ".mx9-sc", viewport: PHONE, app: { route: "/series", root: ".sr-cards > :nth-child(1)" }, ...SAMPLE },
  { id: "M21-series-index-card-go-phone", name: "Series index card with a Start bar, phone", board: "Refresh12-Series-phone", boardStage: ".mx9-sc", boardNth: 1, viewport: PHONE, app: { route: "/series", root: ".sr-cards > :nth-child(2)" }, ...SAMPLE },
  { id: "M21-series-part-rows-phone", name: "Series part rows, phone", board: "Refresh12-Series-phone", boardStage: ".mx9-rows", viewport: PHONE, app: { route: "/series/caching-algorithms-in-rust", root: ".sr-rows" }, ...SAMPLE },
  { id: "M37-articles-head-phone", name: "Articles title and stats, phone", board: "Refresh11-Articles-phone", boardStage: ".mx9-h1", viewport: PHONE, app: { route: "/writing", root: ".wri-ph-h" }, ...SAMPLE },
  { id: "M37-articles-rows-phone", name: "Articles rows, phone", board: "Refresh11-Articles-phone", boardStage: ".mx9-rows", viewport: PHONE, app: { route: "/writing", root: ".wri-rows" }, ...SAMPLE },
  { id: "M37-articles-chips-phone", name: "Articles topic chips and filter button, phone", board: "Refresh04-Writing-list", boardStage: ".mx-filter", viewport: PHONE, app: { route: "/writing", root: ".wri-chiprow" }, ...SAMPLE },
  {
    id: "M310",
    name: "Editor right panel: the shared header, tabs and counts",
    board: REFRESH30,
    boardStage: ".mx11-pn.r .mx11-hd",
    viewport: EDITOR_DESKTOP,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-right-header]", setup: editorReady },
    // The counts are the open document's own.
    text: "ignore",
  },
  {
    id: "M310-left",
    name: "Editor left panel: the shared header",
    board: REFRESH30,
    boardStage: ".mx11-pn:not(.r) .mx11-hd",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-left-header]",
      setup: async (page) => {
        await editorReady(page);
        await page.click(".act button[aria-label=Outline]");
      },
    },
  },
  {
    id: "M311",
    name: "Editor right panel under 300px: the tabs as icons",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M311')) .mx11-hd",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-right-header]",
      setup: async (page) => {
        await editorReady(page);
        await page.click(".ed-pt.block");
      },
    },
    text: "ignore",
  },
  {
    id: "M313",
    name: "Editor closed right panel: the rail",
    board: REFRESH30,
    boardStage: ".mx11-rail",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-rail]",
      setup: async (page) => {
        await editorReady(page);
        await page.keyboard.press("Alt+Control+KeyB");
        await page.waitForTimeout(700);
      },
    },
    // The board's rail is cut to its tile's height; the app's runs the height of the panel.
    text: "ignore",
    maxPixelRatio: 0.6,
  },
  {
    id: "M312",
    name: "Editor Document tab: Ready to publish with jump links",
    board: REFRESH30,
    boardStage: ".mx11-rdy",
    viewport: EDITOR_DESKTOP,
    // A new document is missing its summary, topic and tags.
    app: { route: "/admin/new", auth: true, root: "[data-tile=editor-ready]", setup: editorReady },
    text: "ignore",
  },
  {
    id: "M312-search",
    name: "Editor Document tab: search over the sections",
    board: REFRESH30,
    boardStage: ".mx11-bd .mx8-fld",
    viewport: EDITOR_DESKTOP,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-fold-search]", setup: editorReady },
    // The board counts eight sections; the app counts the ones this kind of document has.
    text: "ignore",
  },
  {
    id: "M306",
    name: "Editor Outline: a heading row with its grip",
    board: REFRESH30,
    boardStage: ".mx11-o:not(.sub)",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-outline-heading]",
      setup: async (page) => {
        await editorReady(page);
        await page.click(".act button[aria-label=Outline]");
      },
    },
    // The heading is the open document's own.
    text: "ignore",
  },
  {
    id: "M307",
    name: "Editor Explorer: a pinned document with its status label",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M307')) .mx8-row",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-file-card]",
      setup: async (page) => {
        await editorReady(page);
        await page.evaluate(() => localStorage.setItem("editor-pins", JSON.stringify(["how-the-assistant-works"])));
        await page.reload({ waitUntil: "networkidle" });
        await editorReady(page);
        await page.waitForSelector("[data-tile=editor-file-card]");
      },
    },
    // The title is the open document's own.
    text: "ignore",
  },
  {
    id: "M309",
    name: "Editor Find: the field with its count of matches and sections",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M309')) .mx8-fld:first-child",
    viewport: EDITOR_DESKTOP,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-find-field]", setup: async (page) => {
        await editorReady(page);
        await page.click(".act button[aria-label='Find and replace']");
        await page.fill(".ed-find input[aria-label=Find]", "the");
        await page.fill(".ed-find input[aria-label=Replace]", "THE");
      } },
    // The count is the open document's own.
    text: "ignore",
  },
  {
    id: "M309-replace-all",
    name: "Editor Find: Replace all with the count",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M309')) .mx8-btn.p",
    viewport: EDITOR_DESKTOP,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-replace-all]", setup: async (page) => {
        await editorReady(page);
        await page.click(".act button[aria-label='Find and replace']");
        await page.fill(".ed-find input[aria-label=Find]", "the");
        await page.fill(".ed-find input[aria-label=Replace]", "THE");
      } },
    text: "ignore",
  },
  {
    id: "M317",
    name: "Editor ✦ AI tab: the waiting rewrites as one proposal card",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M317')) .mx10-pc",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-ai-proposal]",
      setup: async (page) => {
        await editorReady(page);
        await page.evaluate(() => {
          const editor = document.querySelector(".ProseMirror").editor;
          const rewrites = [];
          editor.state.doc.descendants((node, pos) => {
            if (rewrites.length < 2 && node.type.name === "paragraph" && node.textContent.length > 20) {
              rewrites.push({ id: `r${rewrites.length}`, from: pos + 1, to: pos + node.nodeSize - 1, content: [{ type: "text", text: "A shorter version of this paragraph." }], text: "A shorter version of this paragraph.", original: node.textContent, kind: "Shorten", tweaks: [], ops: [], stale: false });
            }
          });
          editor.commands.showRewrites(rewrites);
        });
        await page.click(".ed-pt.ai");
      },
    },
    // The texts are the open document's own paragraphs.
    text: "ignore",
  },
  {
    id: "M315",
    name: "Editor: the drop zone that shows while a view is dragged to the other panel",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M315')) .mx3-st > div > div:first-child",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: ".ed-vdrop",
      setup: async (page) => {
        await editorReady(page);
        const tab = await page.locator(".ed-pt.checks").boundingBox();
        await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2);
        await page.mouse.down();
        await page.mouse.move(tab.x - 120, tab.y + 80, { steps: 6 });
        await page.mouse.move(200, 400, { steps: 6 });
        await page.waitForSelector(".ed-vdrop");
      },
    },
    // The board's stage is a 90px column in a mock layout; the app's zone is as tall as the canvas.
    text: "ignore",
  },
  {
    id: "M143",
    name: "Link preview card",
    board: "Refresh24-Design-ideas",
    boardStage: ".mx3-t:has(.tag:text('M143')) .mx8-card",
    viewport: DESKTOP,
    app: { route: READER_POST, setup: linkCardWithBoardWords, root: "[data-tile=link-card]" },
    ignoreStyle: ["textTransform"], // the board types the meta in capitals; the app sets it in capitals
    text: "ignore", // so "Rust · 9 min" and "RUST · 9 MIN" are the same words
    ignoreExtra: true, // the whole card is a link to the post; the board draws a div
    tolerancePx: 3,
    maxPixelRatio: 0.35, // the strip is the post's topic colour; the board draws a sample gradient
  },
  {
    id: "M144",
    name: "Glossary card",
    board: "Refresh24-Design-ideas",
    boardStage: ".mx3-t:has(.tag:text('M144')) .mx8-card",
    viewport: DESKTOP,
    app: { route: READER_POST, setup: glossaryCard, root: "[data-tile=glossary-card]" },
    // The board draws the link as a span and the app as a link; make them the same kind so they pair.
    board_setup: async (page) => {
      await page.evaluate(() => document.querySelectorAll(".mx3-t .mx8-card .mx8-a").forEach((span) => {
        const link = document.createElement(pill.classList.contains("more") ? "button" : "a"); link.className = span.className; link.setAttribute("style", span.getAttribute("style") ?? ""); link.innerHTML = span.innerHTML; link.href = "#"; span.replaceWith(link);
      }));
    },
    text: "ignore", // the term is the seeded post's own word
    ignoreStyle: ["textTransform", "color", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor"], // "Wiki · MVCC" is typed in capitals on the board and set in capitals in the app; the link takes the post's topic colour, the board's is the sample's
    tolerancePx: 3,
    maxPixelRatio: 0.1,
  },
  {
    id: "M308-scrubber",
    name: "Editor History: the scrubber under the version list",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M308')) .mx8-in > div:last-child",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-history-scrubber]",
      setup: async (page) => {
        await editorReady(page);
        await page.click(".act button[aria-label=History]");
        await page.waitForSelector("[data-tile=editor-history-scrubber]");
      },
    },
    // The board's track is the width of its mock panel; the app's is the panel's.
    text: "ignore",
  },
  {
    id: "M308-named",
    name: "Editor History: a named version with its label",
    board: REFRESH30,
    boardStage: ".mx3-t:has(.tag:text('M308')) .mx8-row:has(b)",
    viewport: EDITOR_DESKTOP,
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-version-named]",
      setup: async (page) => {
        await editorReady(page);
        await page.click(".act button[aria-label=History]");
        await page.waitForSelector(".ed-ver:nth-child(2)");
        if (!(await page.$("[data-tile=editor-version-named]"))) {
          await page.click(".ed-ver:nth-child(2)");
          await page.fill(".ed-vname input", "Before the rewrite");
          await page.click(".ed-vname button");
        }
        await page.waitForSelector("[data-tile=editor-version-named]");
      },
    },
    // The title is the version's own name, and the second line says which version and when.
    text: "ignore",
  },
  {
    id: "M358-refused",
    name: "Optimistic actions: the row an item gets when the server refuses",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M358')) .mx8-row:nth-of-type(2)",
    viewport: DESKTOP,
    // The board draws "Try again" as a span; the app's is a button.
    board_setup: async (page) => {
      await page.evaluate(() => {
        const tile = [...document.querySelectorAll(".mx3-t")].find((candidate) => candidate.offsetParent !== null && candidate.querySelector(".tag")?.textContent?.includes("M358"));
        const row = tile.querySelectorAll(".mx8-row")[1];
        const retry = row.querySelectorAll(":scope > span")[1];
        const button = document.createElement("button"); button.setAttribute("style", retry.getAttribute("style") ?? ""); button.textContent = retry.textContent; retry.replaceWith(button);
      });
    },
    app: {
      route: "/admin/assistant/inbox",
      auth: true,
      root: "[data-tile=refused-note]",
      setup: async (page) => {
        await page.route("**/api/admin/agent/inbox", (route) =>
          route.fulfill({ json: [{ run: "r1", call: "c1", tool: "library.set_status", args: { slug: "x", status: "published" }, asked_at: new Date().toISOString() }] }));
        await page.route("**/api/admin/agent/runs/r1/decision", (route) => route.fulfill({ status: 500, json: { error: "kept its place" } }));
        await page.reload({ waitUntil: "load" });
        await page.click(".ag-inbox .k-btn.go");
        await page.waitForSelector("[data-tile=refused-note]");
        // The board draws the row in a 284 px stage; in the app it fills the page.
        await page.addStyleTag({ content: "[data-tile=refused-note]{width:284px;box-sizing:border-box}" });
      },
    },
    // The reason is the server's own words when it gave one; the board's is the sample's.
    text: "ignore",
  },
  {
    id: "M354",
    name: "Site health board: the rows and their fix buttons",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M354')) .mx8-in",
    viewport: DESKTOP,
    // The board lists its sample rows in a sample order; the app puts what is broken first, then what is merely old.
    board_setup: async (page) => {
      await page.evaluate(() => {
        const tile = [...document.querySelectorAll(".mx3-t")].find((candidate) => candidate.offsetParent !== null && candidate.querySelector(".tag")?.textContent?.includes("M354"));
        const stage = tile.querySelector(".mx8-in");
        // The tile clips its fifth row; the list in the app does not.
        stage.style.bottom = "auto";
        const rows = [...stage.children];
        const order = ["Broken links", "Missing alt text", "Series gap", "Untouched for 12 months", "No backlinks"];
        order.forEach((title) => stage.append(rows.find((row) => row.textContent.startsWith(title))));
        // The board draws the title as a text node and the fix as a span; the app's are buttons inside a wrapper per row.
        for (const row of stage.children) {
          const label = document.createElement("button");
          label.textContent = row.firstChild.textContent;
          label.setAttribute("style", "padding:0;border:0;background:none;color:inherit;font:inherit;text-align:start");
          row.firstChild.replaceWith(label);
          for (const fix of row.querySelectorAll(".mx8-btn")) {
            // A row with one page behind it links straight to that page.
            const control = document.createElement(row.textContent.startsWith("Series gap") ? "a" : "button");
            control.className = fix.className; control.setAttribute("style", fix.getAttribute("style") ?? ""); control.textContent = fix.textContent;
            if (control.tagName === "A") control.setAttribute("href", "/admin/series");
            fix.replaceWith(control);
          }
        }
        for (const row of [...stage.children]) {
          const wrapper = document.createElement("div");
          row.replaceWith(wrapper); wrapper.append(row);
        }
      });
    },
    app: {
      route: "/admin/health",
      auth: true,
      root: "[data-tile=site-health-rows]",
      setup: async (page) => {
        const post = (slug, extra = {}) => ({ slug, title: slug, ...extra });
        const finding = (check, severity, items) => ({ check, severity, items, ignored: [] });
        const board = {
          settings: { untouched_months: 12, ignored: [] },
          links_checked_at: new Date().toISOString(),
          findings: [
            finding("broken_links", "error", [post("a", { count: 3 }), post("b", { count: 2 })]),
            finding("missing_alt", "warning", [post("a", { count: 4 })]),
            finding("series_gap", "warning", [post("raft", { missing_parts: [3] })]),
            finding("untouched", "warning", [post("a"), post("b"), post("c")]),
            finding("no_backlinks", "info", [post("a"), post("b")]),
          ],
        };
        await page.route("**/api/admin/site-health", (route) => route.fulfill({ json: board }));
        await page.route("**/api/admin/ai/availability", (route) =>
          route.fulfill({ json: { model: "test", monthly_cap_cents: 1000, spent_cents: 0, features: [{ feature: "agent", state: "ready" }] } }));
        await page.reload({ waitUntil: "load" });
        await page.click("text=Show suggestions");
        await page.waitForSelector("[data-tile=site-health-rows] .sh-row");
        // The board's stage is 284px wide and 170px tall; the app's list fills the page.
        await page.addStyleTag({ content: "[data-tile=site-health-rows]{width:284px;margin:0;box-sizing:border-box}" });
      },
    },
    // The sample's text is illustrative ("Part 3 missing", counts); the geometry of the rows and buttons is what is compared.
    text: "ignore",
    ignoreExtra: true,
    ignoreStyle: ["textAlign"], // the board draws the fix as a span, the app as a button
    maxPixelRatio: 0.08,
  },
  {
    id: "M345",
    name: "Reading fonts in Aa",
    board: "Refresh33-More-components",
    boardStage: ".mx3-t:has(.tag:text('M345')) .mx8-in",
    // The board's stage is as wide as its tile; the app's panel column is 258px.
    board_setup: async (page, handle) => {
      await handle.evaluate((stage) => {
        stage.style.cssText += ";position:static;width:256px;inset:auto";
        // The board lets a long caption widen its card; the app's panel column holds it, so the caption wraps.
        stage.querySelector(".mx12-aa").style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";
        stage.querySelectorAll(".mx12-aa span").forEach((span) => { span.style.overflowWrap = "anywhere"; });
      });
    },
    viewport: DESKTOP,
    app: {
      route: READER_POST,
      root: "[data-tile=reading-fonts]",
      setup: async (page) => {
        await page.waitForSelector(".px", { timeout: 60_000 });
        await page.waitForTimeout(1200);
        await page.locator('button[aria-label="Reading settings"]').first().click();
        await page.waitForSelector("[data-tile=reading-fonts]");
        // The board's tile has letters on "+" and words on "0".
        await page.locator('.rdl-gl[aria-label="Letter spacing"] button', { hasText: "+" }).first().click();
      },
    },
    // The board's stage is as wide as its tile and lets "Atkinson Hyperlegible" widen a card; the app's panel column is 256px and
    // wraps it, so positions drift by up to a card's width. The copy, the cards and the two switches are the board's.
    tolerancePx: 30,
    maxPixelRatio: 0.4,
    ignoreExtra: true, // the app's cards and steps are buttons; the board draws divs and spans
    ignoreStyle: ["textAlign", "paddingLeft", "paddingRight", "borderTopLeftRadius", "borderBottomLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "backgroundColor", "color", "borderTopColor", "borderRightColor", "borderBottomColor", "borderLeftColor"], // the board's accent is its own orange, the switch is two segments with their own rounding, steps are 8px not 10px so the row fits
  },

  {
    id: "M357",
    name: "Editor cover focal point: tap the cover, each crop previews",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M357')) .mx3-st > div",
    viewport: EDITOR_DESKTOP,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-cover-focus]", setup: uploadCover },
    // The board draws gradients as stand-ins for the photo and 34 px crops on a 340 px stage; the app crops the real cover in the panel's width.
    text: "ignore",
    maxPixelRatio: 0.6,
    tolerancePx: 40,
  },
  {
    id: "M353",
    name: "One date and time picker: the presets under the field",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M353')) .mx8-in > div:first-child > div:last-child",
    viewport: DESKTOP,
    board_setup: async (page) => {
      await page.evaluate(() => document.querySelectorAll(".mx3-t .mx8-in > div:first-child > div:last-child .mx12-chip").forEach((chip) => {
        const button = document.createElement("button"); button.className = chip.className; button.textContent = chip.textContent; chip.replaceWith(button);
      }));
    },
    app: {
      route: "/admin/analytics",
      auth: true,
      root: "[data-tile=datetime-field] .dtf-presets",
      setup: async (page) => {
        await page.getByRole("button", { name: "Since", exact: true }).click();
        await page.waitForSelector("[data-tile=datetime-field]");
        await page.addStyleTag({ content: "[data-tile=datetime-field] .dtf-presets{width:150px}" });
        // The board's second chip is the chosen day.
        await page.locator("[data-tile=datetime-field] .dtf-presets button").nth(1).click();
      },
    },
    // A Since field looks back, so its presets are Today, Yesterday and A week ago; the board's are the publish field's. Chip size, border and selected state are what is compared.
    text: "ignore",
    maxPixelRatio: 0.7,
    tolerancePx: 40,
  },
  {
    id: "M347",
    name: "Cite this post: the menu in the end bar",
    board: "Refresh33-More-components",
    boardStage: ".mx3-t:has(.tag:text('M347')) .mx12-menu",
    viewport: DESKTOP,
    app: {
      route: READER_POST,
      root: ".cite-menu",
      setup: async (page) => {
        await page.evaluate(() => localStorage.setItem("citeChoice", "bibtex"));
        await page.reload({ waitUntil: "load" });
        await page.waitForSelector(".cite-btn", { timeout: 60_000 });
        await page.locator(".cite-btn").scrollIntoViewIfNeeded();
        await page.waitForTimeout(900);
        await page.locator(".cite-btn").click();
        await page.waitForSelector(".cite-menu");
      },
    },
    ignoreExtra: true, // the app's items are buttons with menu roles; the board draws divs
    ignoreStyle: ["backgroundColor"], // the marked row is the page's accent (the post's topic violet); the board's accent is orange
    maxPixelRatio: 0.15, // the same accent tints the marked row
  },
  {
    id: "M346",
    name: "One selection menu: Highlight, Note, Ask, Quote and the overflow",
    board: "Refresh33-More-components",
    boardStage: ".mx3-t:has(.tag:text('M346')) .mx12-menu",
    viewport: DESKTOP,
    app: {
      route: READER_POST,
      root: ".sel-menu",
      setup: async (page) => {
        // Ask shows only when the companion is on; the board draws it, so the app is asked with it on.
        await page.route("**/api/agent/guest/status", (route) => route.fulfill({ json: { state: "ready" } }));
        await page.reload({ waitUntil: "load" });
        await page.waitForSelector(".px-body p", { timeout: 60_000 });
        await page.waitForTimeout(900);
        await page.evaluate(() => {
          const paragraph = [...document.querySelectorAll(".px-body p")].find((candidate) => (candidate.textContent ?? "").length > 120);
          if (!paragraph) return;
          paragraph.scrollIntoView({ block: "center" });
          const text = paragraph.firstChild?.nodeType === 3 ? paragraph.firstChild : paragraph.querySelector("*")?.firstChild;
          if (!text) return;
          const range = document.createRange();
          range.setStart(text, 2);
          range.setEnd(text, Math.min(40, (text.textContent ?? "").length));
          const selection = getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          document.querySelector(".px-body")?.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
        });
        await page.waitForSelector(".sel-menu", { timeout: 10_000 });
        // The board draws Ask lit, which is the app's hover state.
        await page.locator(".sel-menu button", { hasText: "Ask" }).hover();
        await page.waitForTimeout(500);
      },
    },
    ignoreExtra: true, // the app's items are buttons with toolbar roles; the board draws divs
    ignoreStyle: ["backgroundColor"], // the lit row is the page's accent (the post's topic violet); the board's accent is orange
    maxPixelRatio: 0.2,
  },
  {
    id: "M356",
    name: "Editor: edited on another device, with Compare, Take theirs and Keep mine",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M356')) .mx8-in",
    viewport: EDITOR_DESKTOP,
    // The board's third line explains the tile to the reader of the board; it is not part of the banner.
    board_setup: async (page) => {
      await page.evaluate(() => {
        const tile = [...document.querySelectorAll(".mx3-t")].find((candidate) => candidate.textContent.includes("M356"));
        tile?.querySelector(".mx8-meta")?.remove();
        // The board draws its buttons as spans; the app's are buttons.
        tile?.querySelectorAll(".mx8-btn").forEach((span) => {
          const button = document.createElement("button");
          button.className = span.className;
          button.innerHTML = span.innerHTML;
          span.replaceWith(button);
        });
      });
    },
    app: {
      route: EDITOR_ROUTE,
      auth: true,
      root: "[data-tile=editor-elsewhere]",
      setup: async (page) => {
        await editorReady(page);
        // Another device saved two minutes ago: the editor's next freshness check finds a newer version.
        await page.route("**/api/admin/docs/*/version", (route) => route.fulfill({ json: { version: "1", saved_at: Math.floor(Date.now() / 1000) - 120 } }));
        await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
        await page.waitForSelector("[data-tile=editor-elsewhere]");
      },
    },
    // The banner spans the canvas and the board's tile is its 312 px stage.
    text: "ignore",
    maxPixelRatio: 0.7,
    tolerancePx: 40,
  },

  {
    id: "M352",
    name: "Graph as a list: switch, sort and pages grouped by topic",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M352')) .mx8-in",
    // The board draws the list inside a padded stage; the comparison is of the list itself.
    board_setup: async (page, root) => { await root.evaluate((el) => { el.style.position = "static"; el.style.inset = "0"; }); },
    viewport: DESKTOP,
    app: {
      route: "/graph?view=list",
      root: "[data-tile=graph-center]",
      // The board's tile is 308 px wide and lists three sample pages; the app lists the seeded blog, so the same words go in.
      setup: async (page) => {
        await page.waitForSelector("[data-tile=graph-list] .gr-lrow");
        // The page finishes hydrating and reading the read history first; a change made before that is rendered away.
        await page.waitForTimeout(2500);
        await page.addStyleTag({ content: "[data-tile=graph-center]{width:308px}" });
        await page.evaluate(() => {
          const groups = [...document.querySelectorAll("[data-tile=graph-list] .gr-lgrp")];
          groups.slice(2).forEach((group) => group.remove());
          const words = [["Rust · 6", [["Reclaiming memory", "9 links"], ["Hazard pointers", "7 links"]]], ["Databases · 4", [["B-trees", "5 links"]]]];
          groups.slice(0, 2).forEach((group, i) => {
            group.querySelector(".gr-lk").textContent = words[i][0];
            const rows = [...group.querySelectorAll(".gr-lrow")];
            rows.slice(words[i][1].length).forEach((row) => row.closest("li").remove());
            rows.slice(0, words[i][1].length).forEach((row, j) => { row.firstChild.textContent = words[i][1][j][0]; row.querySelector(".gr-lm").textContent = words[i][1][j][1]; });
          });
          document.querySelector(".gr-vfil")?.remove();
          document.querySelector(".gr-lrow.on")?.classList.remove("on");
        });
      },
    },
    // Extra: the screen-reader status line. Left over: the sort is the site's Select (a button and a chevron), the board draws one span "sort: links ▾".
    text: "exact",
    ignoreExtra: true,
    maxPixelRatio: 0.2,
  },
  {
    id: "M355-strip",
    name: "Editor: Signed in for 5 more minutes, with Stay signed in",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M355')) .mx12-strip",
    viewport: EDITOR_DESKTOP,
    // The board's link is an anchor; the app's is a button that renews the token.
    board_setup: async (page) => {
      await page.evaluate(() => document.querySelectorAll(".mx12-strip a").forEach((link) => {
        const button = document.createElement("button");
        button.innerHTML = link.innerHTML;
        link.replaceWith(button);
      }));
    },
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-session-strip] .ed-strip", setup: endSessionIn(5 * 60_000 - 1_000) },
    // The strip spans the canvas; the tile is a 312 px stage.
    text: "ignore",
    maxPixelRatio: 0.7,
    tolerancePx: 40,
  },
  {
    id: "M355-sheet",
    name: "Editor: Sign in again over the draft",
    board: REFRESH33,
    boardStage: ".mx3-t:has(.tag:text('M355')) .mx8-card",
    viewport: EDITOR_DESKTOP,
    app: { route: EDITOR_ROUTE, auth: true, root: "[data-tile=editor-session-sheet]", setup: endSessionIn(-1_000) },
    // The sheet is a dialog with its own header and the draft's real word count and save time.
    text: "ignore",
    maxPixelRatio: 0.7,
    tolerancePx: 40,
  },
  {
    id: "S11-chip",
    name: "Editor: the proactive chip under a paused selection",
    board: EDITOR_ASSIST,
    boardStage: ".ea-pchip",
    viewport: EDITOR_DESKTOP,
    // The board's chip is a grid item and stretches to its column; the app's is absolutely placed and as wide as its buttons.
    board_setup: async (page) => {
      await page.addStyleTag({ content: ".ea-pchip{width:max-content}" });
    },
    app: {
      route: NEW_POST,
      auth: true,
      root: "[data-tile=editor-proactive-chip]",
      setup: async (page) => {
        await assistantOn(page);
        await page.evaluate(() => localStorage.setItem("assist-proactive", "on"));
        await setBody(page, [paragraph("The sixteen spare high bits can hold a counter, so a recycled address no longer looks identical to the old one, which is what makes the compare and swap succeed instead of silently accepting a stale pointer.")]);
        await page.evaluate(() => document.querySelector(".ProseMirror").editor.chain().focus().setTextSelection({ from: 1, to: 200 }).run());
        await page.waitForSelector("[data-tile=editor-proactive-chip]", { timeout: 6000 });
      },
    },
    // The board's chip says "Shorten?" for a sentence of its own; the app picks the action from the selection, and the sample is long enough for Shorten.
    text: "exact",
    maxPixelRatio: 0.2,
  },
  {
    id: "C5-proposal",
    name: "Editor: Split into a series, the proposal",
    board: EDITOR_ASSIST,
    boardStage: ".ag-cardx:has(.ea-part)",
    boardNth: 0,
    viewport: EDITOR_DESKTOP,
    app: { route: NEW_POST, auth: true, root: "[data-tile=editor-split-card]", setup: splitCard(proposal) },
    // The board's post is "Locks in Rust" with 4,200 words; the app's is an untitled sample, so its name and counts differ.
    text: "ignore",
    maxPixelRatio: 0.5,
    tolerancePx: 40,
  },
  {
    id: "C5-too-short",
    name: "Editor: Split into a series, too short",
    board: EDITOR_ASSIST,
    boardStage: ".ag-cardx:has(.tp:text(\"too short\")):has(.sub:text(\"900 words\"))",
    viewport: EDITOR_DESKTOP,
    app: {
      route: NEW_POST,
      auth: true,
      root: "[data-tile=editor-split-card]",
      setup: async (page) => {
        await assistantOn(page);
        await setBody(page, [paragraph(wordsOf(450, "a")), heading("Two"), paragraph(wordsOf(450, "b"))]);
        await page.click('[role=tab]:has-text("Checks")');
        await page.addStyleTag({ content: "[data-tile=editor-split-card]{width:233px}" });
        await page.click('[data-tile=editor-split-card] button:has-text("Look for parts")');
        await page.waitForSelector('[data-tile=editor-split-card] .tp:has-text("too short")');
      },
    },
    // The board says two headings; the sample post has one. The app's card also has a Close, which the board's does not draw.
    text: "ignore",
    ignoreExtra: true,
    maxPixelRatio: 0.35,
    tolerancePx: 40,
  },
  {
    id: "C5-made",
    name: "Editor: Split into a series, made",
    board: EDITOR_ASSIST,
    boardStage: ".ag-cardx:has(.tp:text(\"made\")):has(.ai-acts)",
    viewport: EDITOR_DESKTOP,
    app: {
      route: NEW_POST,
      auth: true,
      root: "[data-tile=editor-split-card]",
      setup: async (page) => {
        // The route is answered here so the run leaves no series behind; the card's words come from its answer.
        await page.route("**/api/admin/series/split", (route) => route.fulfill({ status: 201, json: { series: { slug: "untitled-series", name: "Untitled series", description: "", status: "in_progress", planned_parts: [], outcomes: [], completion: "", parts: [] }, journal: "00000000-0000-7000-8000-000000000000" } }));
        await splitCard(async (loaded) => {
          await proposal(loaded);
          await loaded.click('[data-tile=editor-split-card] button:has-text("Create 3 drafts")');
          await loaded.waitForSelector('[data-tile=editor-split-card] .tp:has-text("made")');
        })(page);
      },
    },
    // The board names the series "Locks in Rust"; the app's post is untitled. The app's card also has a Close the board does not draw.
    text: "ignore",
    ignoreExtra: true,
    maxPixelRatio: 0.35,
    tolerancePx: 40,
  },
  {
    id: "N1-entry",
    name: "Start a post: entry card",
    board: "StartPost1-Flow",
    boardStage: ".sp-tile:has(.sp-tag b:text(\"Entry\")) .sp-card.v",
    board_setup: async (page, root) => root.evaluate((card) => card.querySelectorAll("span.sp-btn").forEach((span) => { const button = document.createElement("button"); button.className = span.className; button.textContent = span.textContent; span.replaceWith(button); })),
    viewport: EDITOR_DESKTOP,
    app: { route: NEW_POST, auth: true, root: "[data-tile=start-post-entry]", setup: async (page) => {
        await startPostReady(page);
        // The board's card sits in a 573px window; the app's fills the editor column.
        await page.addStyleTag({ content: "[data-tile=start-post-entry]{width:573px!important;box-sizing:border-box}" });
      },
    },
    // The board draws its button as a span, so it becomes a button here to be paired with the app's. The board says the card returns "under ⋯ → Start a post"; the editor has no such menu, so the subbar carries the button (noted in the PR).
    text: "ignore",
    ignoreExtra: true,
    ignoreStyle: ["textAlign"], // the stand-in button made from the board's span has no text-align of its own
    maxPixelRatio: 0.2,
    tolerancePx: 8,
  },
  {
    id: "N1-strip",
    name: "Start a post: progress strip",
    board: "StartPost1-Flow",
    boardStage: ".sp-tile:has(.sp-tag b:text(\"Progress strip\")) .sp-flow",
    viewport: EDITOR_DESKTOP,
    app: {
      route: NEW_POST,
      auth: true,
      root: "[data-tile=start-post-strip] .sp-flow",
      setup: async (page) => {
        await startPostReady(page);
        await page.click("[data-tile=start-post-entry] button");
        await page.click('.sp-kind:has-text("Post-mortem")');
        await page.click('.sp-panel button:has-text("Use Post-mortem")');
        await page.fill(".sp-promise-field", "tell a stale hazard pointer from a live one.");
        await page.click('.sp-panel button:has-text("Next")');
        await page.waitForSelector("[data-tile=start-post-strip] .sp-flow");
        // The board's strip is 643px wide; the app's fills the editor column.
        await page.addStyleTag({ content: "[data-tile=start-post-strip] .sp-flow{width:643px!important;box-sizing:border-box}" });
      },
    },
    // The board shows interview question 6; the app is at the choice of how to bring material, so one caption is shorter and wraps once less.
    text: "ignore",
    maxPixelRatio: 0.3,
    tolerancePx: 20,
  },
];
