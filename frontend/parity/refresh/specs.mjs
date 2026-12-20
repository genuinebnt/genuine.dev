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
const PHONE = { width: 390, height: 844 };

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

export const TILES = [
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
  { id: "M20-mr-lead-phone", name: "Most read, first post, phone", board: "Refresh01-Home-lower-phone", boardStage: ".mx-cov", viewport: PHONE, app: { route: "/", root: ".hm-mr:nth-child(1)" }, ...SAMPLE },
  { id: "M20-mr-row-phone", name: "Most read, a ranked row, phone", board: "Refresh01-Home-lower-phone", boardStage: ".mx-pc.thumb.rk3", viewport: PHONE, app: { route: "/", root: ".hm-mr:nth-child(2)" }, ...SAMPLE },
  { id: "M20-sech-phone", name: "Section heading, phone", board: "Refresh01-Home-lower-phone", boardStage: ".mx-sech", boardNth: 2, viewport: PHONE, app: { route: "/", root: ".hm-mostread .hm-sech" }, ...SAMPLE },
  { id: "M20-mr-lead-desktop", name: "Most read, first post, desktop", board: "Refresh02-Home-lower-desktop", boardStage: ".mx-cov", viewport: { width: 1440, height: 900 }, app: { route: "/", root: ".hm-mr:nth-child(1)" }, ...SAMPLE },
  { id: "M21-series-card-phone", name: "Series card, phone", board: "Refresh03-Series-card", boardStage: ".mx-sc", viewport: PHONE, app: { route: "/", root: ".hm-sc:nth-child(1)" }, ...SAMPLE },
  { id: "M21-series-card-complete", name: "Series card, complete, phone", board: "Refresh03-Series-card", boardStage: ".mx-sc", boardNth: 1, viewport: PHONE, app: { route: "/", root: ".hm-sc:nth-child(2)" }, ...SAMPLE },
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
];
