/**
 * What the layout check looks at: every page a person can reach, and the panels that only exist once opened (most
 * layout bugs live in those). Posts and pages are the seeded ones, so a run is the same everywhere.
 *
 * Add a row when you add a page, a panel, a popover or a dialog. `open` brings the panel up; if its control is gone
 * the run fails instead of passing on a closed page. `widths` narrows a state that one width does not have.
 * `explore` is for a panel no press of a control opens (typing, selecting, a right-click): the click-through check
 * (explore.mjs) starts from it as well. `status` is what the server must answer when that is not 200.
 */
import { FESTIVALS, WORLDS } from "../../lib/outfits.ts";
import { AI_USE } from "./aiUse.mjs";
import { namesOf } from "./answers.mjs";
import { api, settle } from "./site.mjs";
import { SPEED_USE } from "./speedUse.mjs";
import { TOOL_SERVERS } from "./toolServers.mjs";

const DESKTOP = 1440;
/** The narrow laptop window, where most cut-off and wrapping bugs show first. */
const LAPTOP = 1024;
const TABLET = 820;
const PHONE = 390;
export const WIDTHS = [DESKTOP, LAPTOP, PHONE];
const WIDE = [DESKTOP, LAPTOP];

const MVCC = "/writing/postgres-mvcc-dead-tuples-and-vacuum";
const EDITOR = "/admin/edit/lru-cache-arena-not-rc-refcell";
const MODEL_READY = { model: "test", monthly_cap_cents: 1000, spent_cents: 0, selection_only: false, features: [{ feature: "rewrite", state: "ready" }] };
const ASSISTANT_READY = { ...MODEL_READY, features: [{ feature: "agent", state: "ready" }] };
const DRAWING_ANSWER = JSON.stringify({
  answer: "",
  changes: [
    { do: "add", id: "reaper", label: "Reaper, every minute", tone: "warn" },
    { do: "connect", from: "claimed", to: "reaper", label: "lease ran out", dashed: true },
    { do: "connect", from: "reaper", to: "pending", label: "put back" },
  ],
});

/** What a comparison says of a figure that `added` was put in: it is the better one, with something to check. */
function verdict(figures, added) {
  const [changed, own] = namesOf(figures, added);
  return JSON.stringify({ better: changed, why: `${changed} shows what happens to a job when its worker stops, which the text spends most of its words on, and ${own} leaves it out.`, wrong: [{ in: changed, what: "The arrow back to the queue crosses the words on the one above it." }, { in: own, what: "Nothing says who puts a job back." }] });
}
/** Answers a question about a figure with `changes`, which put `added` in it, and the comparison that follows with a verdict. */
const comparedAnswer = (changes, added) => ({ instruction, selection }) => ({
  markdown: /^Two versions of one figure/.test(instruction) ? verdict(selection, added) : changes,
  diagnostics: [],
  attempts: 1,
});

/** Another way to say a paragraph: every other sentence of it, in three versions when three were asked for. */
const textAnswer = ({ instruction, selection }) => {
  const sentences = selection.split(/(?<=[.!?])\s+/);
  const without = (n) => sentences.filter((_, index) => sentences.length === 1 || index !== n).join(" ").replace(/\bthe\b/, "one");
  const markdown = /different versions of this text/.test(instruction) ? JSON.stringify([0, 1, 2].map((n) => without(n % sentences.length))) : `${without(1)} That is all there is to it.`;
  // Auto is on: the light model gives three versions, and the other one puts its next answer right.
  const isFirst = markdown.startsWith("[");
  const by = { model: isFirst ? "light-2.5-flash-preview" : "strong-5", job: isFirst ? "words" : null, started: isFirst ? null : "light-2.5-flash-preview" };
  return { markdown, said: "I left out what the next paragraph says again.", diagnostics: [], attempts: 1, by };
};

/** Pastes text into the editor, as a real clipboard would. */
const paste = (p, text) =>
  p.locator(".ed-ws .ProseMirror").evaluate((dom, pasted) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", pasted);
    dom.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, text);
/** Opens the page again with every answer of `paths` held back, so it stays the way it looks while it waits. */
const heldBack = (...paths) => async (p) => {
  for (const path of paths) await p.route(path, () => undefined);
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.locator(".k-wait").first().waitFor();
};
const LONG_TITLE = "A very long title that goes on because the author wanted to say everything about supercalifragilisticexpialidocious_compare_and_swap_loops_and_their_consequences";
/** Opens the page again with every post's title this long, one of its words longer than any card is wide. */
async function longTitles(p) {
  await p.route("**/api/admin/docs", async (route) => {
    const response = await route.fetch();
    return route.fulfill({ response, json: (await response.json()).map((doc) => ({ ...doc, title: LONG_TITLE })) });
  });
  await p.reload();
  await p.getByText(LONG_TITLE).first().waitFor({ state: "attached" });
}
const LINKED_BLOCKS = `:::tabs side-by-side
:::tab "Before"
\`\`\`rust
let page = self.pages.get(&id).expect("the page is resident").write();
let row = page.find(key);
\`\`\`
:::
:::tab "After"
\`\`\`rust
let page = self.pages.get(&id).expect("the page is resident").read();
let row = page.find(key);
\`\`\`
:::
:::

:::tabs side-by-side
:::tab "Readers"
Readers share the page, **writers** still wait.
:::
:::tab "Writers"
A writer waits for every reader.
:::
:::

:::link-card "https://www.postgresql.org/docs/current/btree.html" "PostgreSQL: B-Tree Indexes, their structure and their implementation"
How Postgres lays out B-tree pages, splits them and removes duplicates.
:::

:::link-card "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=90" "B-tree splits, drawn by hand, one page at a time"
A channel
:::
`;

/** An answer with one change per line it names, for a block that is asked about line by line. */
const linesAnswer = (...changes) => JSON.stringify({ answer: "", changes });

/** Opens a panel of a phone's reading page from outside it, as ⌘K does. */
const reading = (event, dialog) => async (p) => {
  await p.locator(".rdr-bar").waitFor();
  await p.evaluate((name) => window.dispatchEvent(new Event(name)), event);
  await p.getByRole("dialog", { name: dialog }).waitFor();
};
/** As if the owner had let readers choose the scenery, which is off to start with; the site hands its menu the settings only then. */
const letReadersChoose = async (p) => {
  const settings = await (await fetch(`${api}/api/festivals`)).json();
  await p.evaluate((site) => (window.__siteFestivals = site), { ...settings, between: "turns", readers_choose: true });
};
/** Opens the sheet behind the header's button on a phone, and a row of it. */
const openYou = (row, next) => async (p) => {
  await p.getByRole("button", { name: "You and settings" }).click();
  const sheet = p.getByRole("dialog", { name: "You" });
  await sheet.waitFor();
  if (!row) return;
  await sheet.getByRole("button", { name: row }).click();
  await p.getByRole("dialog", { name: next }).waitFor();
};
/** The same as `reading`, one row further in. */
const readingThen = (event, dialog, row, next) => async (p) => {
  await reading(event, dialog)(p);
  await p.locator(".k-sheet-menu").getByRole("button", { name: row }).click();
  await p.getByRole("dialog", { name: next }).waitFor();
};

/** Shows a tab of the editor's right panel, or of the phone's sheet, with every closed section in it open. */
async function openInspector(p, { tab, sheet }) {
  const phone = p.locator(".ed-mbar button", { hasText: sheet });
  if (await phone.isVisible()) await phone.click();
  else await p.getByRole("tab", { name: tab }).click();
  const closed = p.locator(".ed-sheet:visible :is(.ed-fold-h, .ed-cov-h)[aria-expanded=false]");
  await p.locator(".ed-sheet:visible .ed-fold-h").first().waitFor();
  while (await closed.count()) await closed.first().click();
}

/** What a browser holds of a reader who has finished a post. */
const readBefore = (slug, percent = 100) => ({ "folio-progress": JSON.stringify({ [slug]: { percent, updatedAt: 1 } }) });

const page = (name, route, extra = {}) => ({ name, route, ...extra });
/** What the site hit, with a message long enough to be cut and one that is a single word without a place to break. */
const errorGroup = (fingerprint, source, message, place, count) => ({
  fingerprint, source, message, place, count, first_seen: "2026-12-20T08:00:00Z", last_seen: "2026-12-24T02:00:00Z", sample: { kind: "render" },
});
/** The first page of a log of three, so its pages are drawn too. */
const SITE_ERRORS = {
  "/api/admin/errors?offset=0": {
    total: 27,
    page_size: 10,
    groups: [
      errorGroup("a", "browser", `The drawing library did not answer in 15 seconds. ${"It was asked for the second time after the first answer was cut off. ".repeat(6)}`, "/writing/building-ssa-form-by-hand", 4),
      errorGroup("b", "server", "connection reset by peer", "GET /api/posts/a-ring-buffer-file-by-file", 128),
      errorGroup("c", "panic", `index_out_of_bounds_${"in_the_page_cache_".repeat(9)}`, "backend/src/infra/cache.rs:118", 1),
      ...Array.from({ length: 7 }, (_, n) => errorGroup(`more-${n}`, "server", `statement timeout after ${n + 5} s`, `GET /api/series/${n}`, n + 2)),
    ],
  },
};

/** The draft is edited on these screens, and the next screen that opens the post must find it as it was. */
const keepNoEdits = (p) => p.route("**/working-copy", (route) => (route.request().method() === "PUT" ? route.fulfill({ json: { ...route.request().postDataJSON(), version: "kept", updated_at: new Date().toISOString() } }) : route.continue()));

/** What is asked on an item of a post is stored with it, and a screen that asks must not leave that behind for the next one. */
const NO_TALKS = { "/item-talks": [], "/item-talks/*": {} };

const admin = (name, route, extra = {}) => ({ name, route, auth: true, ...extra, ...(route.startsWith("/admin/edit/") && { mock: { ...NO_TALKS, ...extra.mock } }) });

const settings = (tab) => admin(`settings-${tab}`, `/admin/settings/${tab}`, { widths: [DESKTOP, PHONE] });

/**
 * The assistant docked beside a page, which leaves the page much less room than the window (ADR room beside a docked
 * panel): a laptop with the column at its default width, and the tightest fit, a smaller laptop with it dragged wide.
 */
const DOCKED = [
  { window: 1512, column: 340 },
  { window: 1280, column: 560 },
];
const beside = (name, route, mock = {}) =>
  DOCKED.map(({ window, column }) =>
    admin(`docked-${column}-${name}`, route, {
      widths: [window],
      storage: { "genuine:assistant.dock": "open", "genuine:assistant.dock.mode": "docked", "genuine:assistant.dock.width": String(column) },
      // The dock only shows with the assistant switched on, which a seeded site has not done.
      mock: { "/api/admin/ai/features": { features: [{ feature: "agent", on: true }] }, ...mock },
      open: (p) => p.locator(".ag-dk").waitFor(),
    }),
  );

/** Zen is only the words, so they stand in the middle of the room the page has, under a bar that does too. */
const wordsInTheMiddle = (words, bar) => async (p) => {
  await p.locator(bar).waitFor();
  const middle = await p.evaluate(() => {
    const { paddingRight } = getComputedStyle(document.body);
    return (document.body.clientWidth - parseFloat(paddingRight)) / 2;
  });
  for (const selector of [words, bar]) {
    const box = await p.locator(selector).first().boundingBox();
    const off = Math.round(box.x + box.width / 2 - middle);
    if (Math.abs(off) > 1) throw new Error(`${selector} is ${off}px off the middle of the page`);
  }
};
const IN_ZEN = { readingPrefs: JSON.stringify({ focusMode: true }) };
// A phone has no bar of zen's own: its reading bar has the way out.
const readInZen = (p) => wordsInTheMiddle("#reading-target .px", p.viewportSize().width > 760 ? ".zen-bar" : ".hdr.reading .hd-rd")(p);
const ZEN = [
  page("zen-post", MVCC, { storage: IN_ZEN, open: readInZen }),
  page("zen-post-christmas", `${MVCC}?festival=christmas`, { storage: IN_ZEN, open: readInZen }),
  page("zen-wiki", "/wiki/distributed-systems-primer/cap-theorem-and-consistency-models", { storage: IN_ZEN, open: readInZen }),
  ...beside("zen-post", MVCC).map((row) => ({ ...row, storage: { ...row.storage, ...IN_ZEN }, open: (p) => row.open(p).then(() => readInZen(p)) })),
  admin("zen-editor", EDITOR, {
    widths: WIDE,
    open: async (p) => {
      await p.locator(".ed-ws .ProseMirror").waitFor();
      await p.keyboard.press("Control+.");
      await wordsInTheMiddle(".ed-ws .ProseMirror", ".ed-zen")(p);
    },
  }),
];

/** The bell with an assistant's long answer and a long error in it, which a seeded site does not have. */
const LONG_ANSWER = "Here are **two** series.\n\n---\n\n### Series 1: Distributed storage and database internals\n\n* **Why:** the posts `how-a-b-tree-survives-a-crash` and `postgres-mvcc-dead-tuples-and-vacuum` belong together.\n\n1. Connection pooling\n2. Write-ahead logging\n\n| Part | Gap |\n|---|---|\n| 4 | WAL |\n\n```rust\nfn sync(file: &File) -> io::Result<()> { file.sync_data() }\n```";
const LONG_ERROR = "/api/posts/{slug}/comments: error returned from database: column \"reader_id\" of relation \"comments\" does not exist at character 214 while inserting a row";
const notice = (id, kind, title, body) => ({ id, kind, title, body, href: "/admin/assistant", document_slug: null, subject_id: kind === "workflow_notice" ? "0190aaaa-0000-7000-8000-000000000001" : null, quote: null, read_at: null, resolved_at: null, created_at: new Date().toISOString() });
const BELL = {
  "/api/admin/ai/availability": { model: "m", monthly_cap_cents: 1000, spent_cents: 0, selection_only: false, features: [{ feature: "agent", state: "ready" }] },
  "/api/admin/notifications?limit=20": {
    items: [notice("n1", "workflow_notice", "A series plan", LONG_ANSWER), notice("n2", "error_new", "New error on the site", LONG_ERROR), notice("n3", "backup_failed", "Backup failed", "disk full")],
    unread: 3,
    next_scheduled: null,
  },
};
const openBell = async (p) => {
  await p.locator(".hd-bell").first().click();
  await p.getByRole("button", { name: /A series plan/ }).waitFor();
};

/** The assistant with changes from earlier conversations waiting, which a seeded site does not have: the cards with Accept all under them, then what stands there after it. */
const EDITS = [
  ["wal-crash-recovery", "The log is flushed when the transaction commits.", "The log is flushed before the commit returns, so a crash loses nothing the client was told is safe."],
  ["postgres-mvcc-dead-tuples-and-vacuum", "Vacuum is slow.", "Vacuum reads every page the visibility map cannot rule out."],
  ["how-a-b-tree-survives-a-crash", "Pages split.", "A full page splits in two and the parent learns the new key."],
];
const PACELC = "pacelc-in-practice";
const waitingFor = (changes) => ({
  "/api/admin/ai/features": { features: [{ feature: "agent", on: true }] },
  "/api/admin/ai/availability": BELL["/api/admin/ai/availability"],
  "/api/admin/agent/jobs": {
    running: [],
    recent: [],
    needs_you: changes.map(({ tool = "docs.replace_text", args }, index) => ({
      run: `p${index}`,
      call: `proposal:p${index}`,
      tool,
      args,
      asked_at: "2026-12-22T10:00:00Z",
      thread: null,
      proposal: { id: `p${index}`, source: "publishing" },
    })),
  },
  "/api/admin/agent/proposals/*/accept": {},
  ...Object.fromEntries(
    changes.map(({ tool = "docs.replace_text", args }, index) => [
      `/api/admin/agent/journal?run=p${index}`,
      [{ id: `e${index}`, run_id: `p${index}`, call_id: `proposal:p${index}`, actor: "assistant", tool, target_kind: "document", target_id: args.slug, before: { text: args.quote ?? "" }, after: { text: args.replacement ?? "More." }, state: "applied", parent_id: null, created_at: `2026-12-22T10:0${index}:00Z` }],
    ]),
  ),
});
const NO_PRICE = { input: null, output: null };
const named = (...names) => names.map((name) => ({ name, can: null }));
/** The AI settings with keys of two providers, whose lists have come. `gone` says the readers' model was retired. */
const MODELS_OF_TWO = (gone) => ({
  "/api/admin/ai/settings": {
    provider: "anthropic", model: "strong-5", fast_provider: "gemini", fast_model: "light-2.5-flash-preview", base_url: null,
    sharing: { readers_may_use_main: false, small_jobs: "readers", own_work: "auto" }, thinking: "normal", api_keys_masked: { anthropic: "sk-...a1b2", gemini: "sk-...c3d4" },
  },
  "/api/admin/ai/jobs": [
    { job: "chart", decided: 8, turned_down: 3, moved: true },
    { job: "words", decided: 10, turned_down: 1, moved: false },
    { job: "change", decided: 10, turned_down: 4, moved: true },
  ],
  "/api/admin/ai/settings/models": {
    providers: [
      { provider: "anthropic", models: named("light-4", "strong-4", "strong-5", "strong-5-with-a-very-long-name-2026-12-01"), problem: null },
      { provider: "openai", models: [], problem: "the provider refused the key" },
      { provider: "gemini", models: named("light-3-flash", "light-3.1-flash", "strong-3-pro"), problem: null },
    ],
    main_gone: false,
    readers_gone: gone,
  },
  "/api/admin/ai/prices": [
    { provider: "anthropic", model: "strong-5", listed: { input: 3, output: 15 }, assumed: NO_PRICE, own: { input: null, output: 12.5 } },
    { provider: "gemini", model: "light-2.5-flash-preview", listed: NO_PRICE, assumed: { input: 1.5, output: 9 }, own: NO_PRICE },
    { provider: "openai-compatible", model: "house-model", listed: NO_PRICE, assumed: NO_PRICE, own: NO_PRICE },
  ],
});
/** Three answers that changed one post: a long question, one that changed the same words later, and one on its own. */
const CHANGED = [
  ["r1", "Say it stronger", "Length alone says little.", "Length alone hides the problem."],
  ["r2", "Shorten the part about measuring, and keep every word that somebody who only skims the page would still need to follow what comes after it", "The length tells you nothing on its own.", "Length alone says little."],
  ["r3", "Tidy the last line", "A log is a list.", "A log is only a list."],
];
const CHANGE_LIST = {
  "/api/admin/agent/journal/runs": CHANGED.map(([run, question], index) => ({ run, thread: "0190aaaa-0000-7000-8000-000000000001", question, routine: null, changes: 1, last_at: `2026-12-22T10:0${5 - index}:00Z` })),
  ...Object.fromEntries(
    CHANGED.map(([run, , before, after], index) => [
      `/api/admin/agent/journal?run=${run}`,
      [{ id: run, run_id: run, call_id: null, actor: "assistant", tool: "docs.replace_text", target_kind: "document", target_id: PACELC, before: { text: before }, after: { text: after }, state: "applied", parent_id: null, created_at: `2026-12-22T10:0${5 - index}:00Z` }],
    ]),
  ),
};
/** The same with a key for the models of many makers, and one picked for readers that cannot use tools. */
const MODELS_OF_MANY = () => {
  const two = MODELS_OF_TWO(false);
  const can = (see, use_tools) => ({ see, use_tools });
  two["/api/admin/ai/settings"].api_keys_masked.openrouter = "sk-...e5f6";
  Object.assign(two["/api/admin/ai/settings"], { fast_provider: "openrouter", fast_model: "second-maker/light-7b-instruct" });
  two["/api/admin/ai/settings/models"].providers.push({
    provider: "openrouter",
    models: [
      { name: "first-maker/strong-6-thinking-preview", can: can(true, true) },
      { name: "first-maker/strong-6-thinking-preview:free", can: can(false, true) },
      { name: "second-maker/light-7b-instruct", can: can(false, false) },
    ],
    problem: null,
  });
  return two;
};
/** Findings about the site's health, as the admin home gets them, worst first. */
const FAULTS = [
  ["failed_deploy", "act", "Deploy 4f2a91c was rolled back", "The site is running the version before it.", "Open deploys", "/admin/settings/deploy"],
  ["backup_age", "warn", "No database backup has been recorded", "The server has not reported one; it needs the nightly job and OPS_TOKEN set.", "Open backups", "/admin/analytics/server#backups"],
  ["disk_space", "warn", "The disk is 84% full", "A full disk stops the database, and with it every save and every backup.", "Open the server page", "/admin/analytics/server"],
  ["failure_clusters", "note", "3 assistant runs stopped: the AI key hit its request limit", "Nothing is broken: a key allows only so many requests. The AI page shows what used them.", "See AI use", "/admin/analytics/ai"],
  ["memories_waiting", "note", "2 memories wait for your approval", "The oldest has waited 5 days.", "Review them", "/admin/assistant"],
  ["speed_distance", "note", "Distance is most of what you wait for", "The server answers fast; the road to it is long.", "Open Speed", "/admin/analytics/speed"],
  ["missing_alt", "note", "3 images across 2 posts have no alt text", "Screen readers skip them, and search engines cannot tell what they show.", "Open site health", "/admin/health?open=missing_alt"],
];
const needsALook = (count) => ({
  "/api/admin/insights?surface=home&*": {
    insights: FAULTS.slice(0, count).map(([detector, severity, headline, body, label, href]) => ({
      key: detector, detector, severity, state: "seen", headline, body, action: { label, href }, ask: null, subject: { kind: "site", id: detector }, phrased: false, facts: [],
    })),
    quiet: null,
    browser_zone: null,
  },
});
const openNeeds = async (p) => {
  await p.locator(".nal-card").first().waitFor({ state: "attached" });
  const closed = p.locator(".nal-fold > summary, .nal-more").first();
  if (await closed.count()) await closed.click();
};
const WAITING = waitingFor(EDITS.map(([slug, quote, replacement]) => ({ args: { slug, quote, replacement } })));
/** A change to each kind of drawing: the boxes of a `:::flow`, and words in the pasted SVG of a step-by-step one. */
const REDRAWN = waitingFor([
  {
    tool: "docs.change_diagram",
    args: {
      slug: "what-skip-locked-actually-does",
      quote: "claimed -> done: success",
      edits: [{ do: "add", id: "dead", label: "Dead letters", tone: "bad" }, { do: "connect", from: "failed", to: "dead", label: "kept for a look" }],
    },
  },
  { args: { slug: "ssrf-to-internal-dashboards", quote: 'font-size="10.5">internet</text>', replacement: 'font-size="10.5">any account</text>' } },
]);
/** A small working toy for a post, with the checks this browser makes of it before it can be added. */
const TOY_OFFERED = waitingFor([
  {
    tool: "docs.insert_block",
    args: {
      slug: PACELC,
      after: "stale answer is acceptable",
      directive: "toy",
      args: { title: "How old is the answer?" },
      body: "Move the replica further behind and read again.\n\n```html\n<label>Behind by <input type=\"range\" min=\"0\" max=\"50\" value=\"20\"> ms</label>\n<p class=\"say\" id=\"say\"></p>\n<script>\n  const behind = document.querySelector(\"input\"), say = document.getElementById(\"say\");\n  const read = () => { say.textContent = `A read may be ${behind.value} ms old.`; };\n  behind.oninput = read;\n  read();\n</script>\n```",
    },
  },
]);
const openRedrawn = async (p) => {
  await p.locator("button.ag-ask").first().click();
  await p.getByRole("figure", { name: "The drawing now" }).nth(1).waitFor();
};
const openWaiting = async (p) => {
  await p.locator("button.ag-ask").first().click();
  await p.getByRole("button", { name: "Accept all 3" }).waitFor();
};
const acceptWaiting = async (p) => {
  await openWaiting(p);
  await p.getByRole("button", { name: "Accept all 3" }).click();
  await p.getByRole("button", { name: "Undo all" }).waitFor();
};

/** One of the three closed: a line in its place. */
const closeWaiting = async (p) => {
  await openWaiting(p);
  await p.getByRole("button", { name: "Close", exact: true }).nth(1).click();
  await p.locator(".ag-folded").waitFor();
  await p.getByRole("button", { name: "Accept all 2" }).waitFor();
};
/** A conversation with an answer that was cut off before a later one came, and one more message that got none. */
const CUT_OFF_THREAD = {
  id: "cut-off", title: "What does fsync promise?", pinned: false, archived: false, updated_at: "2026-12-23T10:00:00Z", preview: "", hit: null, turns: 3, left_out: [], context_limit_chars: 24000,
  turns_list: [
    ["failed", "What does fsync promise?", "It returns once the device says the pages are on stable storage, and the"],
    ["finished", "Go on", "The promise covers the file’s data and the metadata needed to read it back."],
    ["failed", "And the directory entry?", null],
  ].map(([status, prompt, answer], index) => ({ run_id: `cut-${index}`, prompt, answer, status, created_at: `2026-12-23T09:5${index}:00Z` })),
};
const CUT_OFF = {
  "/api/admin/ai/features": { features: [{ feature: "agent", on: true }] },
  "/api/admin/ai/availability": BELL["/api/admin/ai/availability"],
  "/api/admin/agent/threads/cut-off": CUT_OFF_THREAD,
};

/** The bar's list of what a row of facts can become. */
const WITH_FACTS = "/admin/edit/writing-a-lock-free-queue-from-scratch";
const openTurnInto = async (p) => {
  await p.locator(".ProseMirror > .node-directive").first().click({ position: { x: 30, y: 14 } });
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: /^Turn into/ }).click();
  await p.getByRole("menu", { name: "Turn this block into" }).waitFor();
};

/** ⌘K's own conversation, kept from before the page was loaded: its last answer asks to change a post, which a seeded site has no model for. */
const KEPT_IN_K = { id: "kept-in-k", title: "Tighten the opening", at: "2026-12-24T10:00:00Z" };
const KEPT_CHANGE = { id: "c1", tool: "docs.replace_text", args: { slug: EDITS[0][0], quote: EDITS[0][1], replacement: EDITS[0][2] } };
const KEPT_ANSWER = [
  { t: "started", run: "kept-0", contract: "0.3.0" },
  { t: "effect", effect: { effect: "request_owner", call: KEPT_CHANGE } },
];
const KEPT_THREAD = {
  "/api/admin/ai/features": CUT_OFF["/api/admin/ai/features"],
  "/api/admin/ai/availability": BELL["/api/admin/ai/availability"],
  "/api/admin/agent/threads/kept-in-k": {
    ...CUT_OFF_THREAD, id: KEPT_IN_K.id, title: KEPT_IN_K.title, turns: 1,
    turns_list: [{ run_id: "kept-0", prompt: KEPT_IN_K.title, answer: null, status: "running", created_at: KEPT_IN_K.at }],
  },
};
/** The same conversation when its answer failed. */
const FAILED_ANSWER = [KEPT_ANSWER[0], { t: "finished", run: { id: "kept-0", state: { state: "failed", kind: "model", class: "server" }, steps: 1, usage: { input_tokens: 0, output_tokens: 0, cost_micros: 0 } } }];
const openKept = async (p, answer = KEPT_ANSWER) => {
  await p.route("**/api/admin/agent/runs/kept-0/events?*", (route) => {
    // After the change nothing more comes until it is answered, so a later look at the stream is left open.
    if (route.request().url().endsWith("after=0")) void route.fulfill({ contentType: "application/x-ndjson", body: answer.map((frame) => `${JSON.stringify(frame)}\n`).join("") });
  });
  await p.evaluate((place) => sessionStorage.setItem("genuine:palette.thread", JSON.stringify(place)), KEPT_IN_K);
  await p.reload();
  await settle(p);
  await p.keyboard.press("Control+k");
  await p.getByRole("dialog", { name: "Search" }).locator(".sp-ask").first().waitFor();
  await p.keyboard.press("Tab");
  await p.getByRole("option", { name: /Tighten the opening/ }).waitFor();
};

/** An answer to a message that asked for three blocks: one is in the text, one waits for a yes, and one is still to come. */
const BLOCKS_ANSWER = [
  { t: "started", run: "blocks-0", contract: "0.3.0" },
  { t: "text", text: "Here is the first one.\n\n| Run | p99 |\n|---|---|\n| Before | 410 |\n| After | 71 |\n" },
  { t: "effect", effect: { effect: "request_owner", call: { id: "b1", tool: "docs.insert_block", args: { slug: "raft-leader-election-walkthrough", after: "Raft exists because Paxos is correct and unreadable", directive: "chart", args: { unit: "ms", title: "p99 commit" }, body: "Run | p99\nBefore | 410\nAfter | 71" } } } },
];
const BLOCKS_THREAD = {
  "/api/admin/ai/features": CUT_OFF["/api/admin/ai/features"],
  "/api/admin/ai/availability": BELL["/api/admin/ai/availability"],
  "/api/admin/agent/threads/blocks": {
    ...CUT_OFF_THREAD, id: "blocks", title: "Three blocks", turns: 1,
    turns_list: [{ run_id: "blocks-0", prompt: "Show the runs as a /table, the latency as a /chart and the vote as a /sequence in the post on elections", answer: null, status: "running", created_at: "2026-12-24T10:00:00Z" }],
  },
};
const openBlocks = (answer, shown) => async (p) => {
  await p.route("**/api/admin/agent/runs/blocks-0/events?*", (route) => {
    if (route.request().url().endsWith("after=0")) void route.fulfill({ contentType: "application/x-ndjson", body: answer.map((frame) => `${JSON.stringify(frame)}\n`).join("") });
  });
  await p.reload();
  await settle(p);
  await p.locator(shown).first().waitFor();
};

/** An answer that offers three covers for a post, picked by the post's own words. */
const COVERS_OFFERED = {
  "/api/admin/ai/features": CUT_OFF["/api/admin/ai/features"],
  "/api/admin/ai/availability": BELL["/api/admin/ai/availability"],
  "/api/admin/agent/threads/covers": {
    ...CUT_OFF_THREAD, id: "covers", title: "A cover for the B-tree post", turns: 1,
    turns_list: [{ run_id: "covers-0", prompt: "Find a cover for the B-tree post", answer: "These three fit what the post is about.", status: "finished", created_at: "2026-12-23T09:50:00Z", covers: ["how-a-b-tree-survives-a-crash"] }],
  },
};

/** A question that was asked three ways, and what each led to. */
const WAY_RUNS = [
  ["Suggest an opening for the queue post", "**Start with the moment it breaks.**\n\nAt 9:02 every order went through. At 9:04 none did.\n\n```sql\nselect count(*) from orders where state = 'waiting' and created_at < now() - interval '2 minutes';\n```"],
  ["Suggest an opening for the queue post, and keep it calm", "**Start with the plain rule.**\n\nA queue is a promise to do something later. It holds as long as later keeps coming."],
  ["Suggest an opening for the queue post in one line", "A full queue is not a busy one."],
].map(([prompt, answer], index) => ({ run_id: `way-${index}`, prompt, answer, status: "finished", created_at: `2026-12-23T09:5${index}:00Z`, versions: ["way-0", "way-1", "way-2"], models: ["light-2.5-flash-preview", "strong-5"] }));
const THREE_WAYS = {
  "/api/admin/ai/features": CUT_OFF["/api/admin/ai/features"],
  "/api/admin/ai/availability": BELL["/api/admin/ai/availability"],
  "/api/admin/agent/threads/ways": {
    ...CUT_OFF_THREAD, id: "ways", title: "What is the queue post about?", turns: 2,
    turns_list: [{ run_id: "ways-before", prompt: "What is the queue post about?", answer: "It explains why a queue stalls.", status: "finished", created_at: "2026-12-23T09:40:00Z" }, WAY_RUNS[1]],
  },
  "/api/admin/agent/threads/ways/ways/way-1": WAY_RUNS.map((turn) => ({ run_id: turn.run_id, turns: [turn] })),
};

/** Chats found by what is in them, and none for a search that asks too much. */
const FOUND_CHATS = {
  ...THREE_WAYS,
  "/api/admin/agent/threads?*": [
    { ...CUT_OFF_THREAD, id: "ways", title: "A picture of the queue that stopped answering on a Monday morning", turns: 2, hit: "Here is the queue as a line of jobs, with the slow one at the front holding up the rest.", hit_run: "way-1", hit_wrong: true, about_scope: "document" },
    { ...CUT_OFF_THREAD, id: "caches", title: "How do the caches differ?", turns: 9, hit: "This drawing sets the two caches side by side, with the item each one would throw out next.", hit_run: "c-3" },
  ],
};
const searchChats = (typed) => async (p) => {
  if (!(await p.locator(".ag-hl").isVisible())) await p.getByRole("button", { name: "History" }).click();
  await p.getByRole("button", { name: "Filter", exact: true }).click();
  await p.locator(".k-menu .k-opt", { hasText: "A drawing" }).waitFor();
  await p.keyboard.type(typed);
};

/** A message about some words of the answer before it, in a chat long enough to leave that answer behind. */
const REPLIED = {
  ...THREE_WAYS,
  "/api/admin/agent/threads/beef0001": {
    ...CUT_OFF_THREAD, id: "beef0001", title: "What is the queue post missing?", turns: 3,
    turns_list: [
      { run_id: "re-0", prompt: "What is the queue post missing?", answer: "**Three things a reader will ask.**\n\n1. How to tell a busy queue from a stuck one. You say the queue was full, but a full queue can still be moving.\n2. What to do in the first five minutes.\n3. Where the limit should sit.", status: "finished", created_at: "2026-12-23T09:40:00Z" },
      WAY_RUNS[0],
      { run_id: "re-2", prompt: "Can you say this with an example?", answer: `Ten thousand thumbnails clear in a minute. ${"Ten video exports can hold everyone up for an hour. ".repeat(24)}`, status: "finished", created_at: "2026-12-23T09:58:00Z", reply_to: { run: "re-0", quote: "You say the queue was full, but a full queue can still be moving." } },
    ],
  },
};
const openReplied = async (p) => {
  await p.getByRole("button", { name: /^Replying to: You say the queue was full/ }).waitFor();
  await p.waitForFunction(() => !document.querySelector(".ag-ans.streaming"));
};
const rateLast = async (p, reason) => {
  await p.getByRole("button", { name: "Not good" }).last().click();
  await p.getByRole("button", { name: reason, exact: true }).click();
};
/** Selects the second paragraph's words in the last answer, as three clicks do. */
const selectWords = (p) => p.evaluate(() => {
  const words = [...document.querySelectorAll("[data-run] p, [data-run] li")].at(-1);
  words.scrollIntoView({ block: "center" });
  window.getSelection().setBaseAndExtent(words, 0, words, words.childNodes.length);
});

/** Two questions pinned to the home: a long answer, and one that could not be asked again. */
const PINNED_ANSWERS = {
  "/api/admin/agent/pinned": [
    { run_id: "pin-1", thread_id: "a", prompt: "Which drafts have waited longest, and what does each still need before it can go out?", answer: "**Lock-free queues** has waited 41 days and needs a figure for the retry loop. **Epochs, explained** has waited 30 days: its last section is empty and two links go nowhere. **Arena allocators, part 2** only needs a cover. If you have one evening, start with the arena post, since it could go out tomorrow. The queue post needs the most work, because the figure decides how the second half reads.", answered_at: "2026-12-23T09:40:00Z", asking: false, paused: false, problem: null },
    { run_id: "pin-2", thread_id: "b", prompt: "Which links are broken?", answer: "None since the last check.", answered_at: "2026-12-20T09:40:00Z", asking: false, paused: false, problem: "The assistant is over this month's budget." },
  ],
};

/** Several changes for one draft, of every kind the finished reading marks: small ones, ones to look at, a table, a new title and a new block. */
const TOGETHER = waitingFor([
  { args: { slug: PACELC, quote: "CAP gets the attention, but it only describes the rare minutes a network is", replacement: "CAP gets the attention, but it describes the minutes a network is" } },
  { args: { slug: PACELC, quote: "a read on another replica may not see it yet", replacement: "a read on another replica sees it 5 ms later", why: "A number says more than “may not”. It is the lag you measured in the post about replicas, so check that it still holds before you keep it." } },
  { args: { slug: PACELC, quote: "tunable per query, latency by default", replacement: "chosen per query" } },
  { tool: "docs.set_metadata", args: { slug: PACELC, title: "PACELC in practice: what a database does on the days when nothing is broken" } },
  { tool: "docs.insert_block", args: { slug: PACELC, after: "stale answer is acceptable", directive: "callout", args: { tone: "tip", title: "Name the read path first" }, body: "Then pick the setting." } },
]);
const readFinished = (then = async () => {}) => ({
  mock: TOGETHER,
  open: async (p) => {
    await p.locator("button.ag-ask").first().click();
    await p.getByRole("button", { name: "Read it finished" }).click();
    await p.locator(".rfn-doc .px [data-change]").first().waitFor();
    await then(p);
  },
});
/** Three ways to draw one text, with a name in the first that the text does not have. */
const THREE_PICTURES = JSON.stringify({
  best: 0,
  pictures: [
    { kind: "flow", why: "Best when the parts matter most: what a reader sees, and what it is hidden from.", title: "Which version a reader sees", desc: "A reader checks a version.", nodes: [{ id: "reader", label: "Reader", tone: "fnc" }, { id: "tuple", label: "Row version", tone: "acc" }, { id: "log", label: "Kafka", tone: "grn" }], edges: [{ from: "reader", to: "tuple", label: "checks" }, { from: "tuple", to: "log" }] },
    { kind: "sequence", why: "Best here: it shows the check that comes before the answer.", people: ["Reader", "Row version", "Commit log"], messages: [{ from: "Reader", to: "Row version", text: "who wrote you?" }, { from: "Row version", to: "Commit log", text: "did it commit?" }, { from: "Commit log", to: "Reader", text: "yes, so it is visible", reply: true }] },
    { kind: "compare", why: "Best for one version against the other.", columns: ["Visible", "Hidden"], rows: [{ name: "Writer", cells: ["committed", "still running"] }, { name: "Deleter", cells: ["none", "committed before"] }] },
  ],
});
const PHOTO_ANSWER = JSON.stringify({ differs: "", drawings: [{
  kind: "flow",
  title: "How a job runs, from the whiteboard in the small meeting room", desc: "A job goes through a queue.", unsure: ["Postgres, one copy"],
  nodes: [{ id: "api", label: "API", tone: "fnc" }, { id: "queue", label: "Queue", tone: "acc" }, { id: "worker", label: "Worker", tone: "vio" }, { id: "db", label: "Postgres, one copy", tone: "grn" }],
  edges: [{ from: "api", to: "queue", label: "push" }, { from: "queue", to: "worker" }, { from: "worker", to: "db" }],
}] });
/** Two drawings on one photo: numbers read off a scale, names too long for a narrow column, and words that do not agree with it. */
const PHOTO_OF_TWO = JSON.stringify({
  differs: "You say there are four kinds of lock; the photo has three bars.",
  drawings: [
    { kind: "chart", title: "p99 wait for a row, 64 writers at once", unit: "ms", better: "lower", categories: ["Mutex", "RwLock, writers first", "Lock-free"], series: [{ name: "", values: [48, 14, 3] }], numbers: "axis", unsure: ["RwLock, writers first"] },
    { kind: "table", header: ["Lock", "Readers", "Writers", "What a waiting thread does"], rows: [["Mutex", "one", "one", "sleeps in the kernel"], ["RwLock", "many", "one", "sleeps in the kernel"], ["Lock-free", "many", "many", "tries again"]], unsure: [] },
  ],
});
/** A picture small enough to write down here: what is in it is the mocked answer's business. */
const DOT = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

/** The assistant's message box with files on it, and while it listens: a seeded site has neither a model nor a microphone. */
const HEARING = {
  "/api/admin/ai/features": { features: [{ feature: "agent", on: true }] },
  "/api/admin/ai/availability": { model: "m", monthly_cap_cents: 1000, spent_cents: 0, selection_only: false, reads: { pictures: true, pdf: false }, assistant_reads: { pictures: true, pdf: false }, listener: "a-model", features: [{ feature: "agent", state: "ready" }] },
};
const file = (name, mimeType, text) => ({ name, mimeType, buffer: Buffer.from(text) });
const attachFiles = async (p) => {
  await p.locator(".cz input[type=file]").setInputFiles([
    file("a-long-name-for-the-notes-of-the-storage-engine-meeting.md", "text/markdown", "# Notes"),
    file("scan.pdf", "application/pdf", "%PDF-1.7"),
    file("song.mp3", "audio/mpeg", "ID3"),
  ]);
  await p.locator(".cz-file").first().waitFor();
};

/** A message that points at a section and at a series, with the menu open on what is inside a post. */
const pointAtParts = async (p) => {
  const box = p.locator(".cz textarea");
  await box.fill("Compare @crafting-a-parser-lexer#");
  await p.getByRole("option", { name: /^All of it/ }).waitFor();
  await p.getByRole("option").nth(1).click();
  await box.pressSequentially("with @crafting-a-parser-lexer#not-there and @series/crafting-a-parser-in-rust in @crafting-a-parser-lexer#");
  await p.locator(".cz-pt.gone").waitFor();
  await p.getByRole("option", { name: /^All of it/ }).waitFor();
};

/** A message that asks for two blocks about a post, with something filled in and the menu of one field open. */
const askForBlocks = async (p) => {
  const box = p.locator(".cz textarea");
  await box.fill("Show the latency as a /chart and a retry as a /sequence in @crafting-a-parser-lexer now");
  await p.locator(".cz-pt").waitFor();
  const card = p.locator("[data-block='0']");
  const fields = card.locator(".fs button");
  const open = async (name) => {
    if (await fields.first().isVisible()) return fields.filter({ hasText: name }).click();
    await card.locator(".all").click();
    await p.getByRole("option", { name }).click();
  };
  await open("Data");
  await p.getByLabel("Paste numbers or rows").fill("a very long name for a measurement 410; the same after 71; at night 96");
  await p.keyboard.press("Enter");
  await open("Where");
  await p.getByRole("option", { name: "End of the post" }).waitFor();
};

/** Every kind of block `/` offers, with the commands under them. */
const everyBlock = async (p) => {
  await p.locator(".cz textarea").pressSequentially("/");
  await p.getByRole("option", { name: /^All \d+ blocks$/ }).click();
  await p.getByRole("option", { name: /^\/plan(?!-)/ }).waitFor();
};

/** The pages where a festival has drawings of its own besides Home, and the admin's. */
const dressed = (festival) => {
  const name = festival.replaceAll("_", "-");
  return [
    page(`writing-${name}`, `/writing?festival=${festival}`),
    page(`search-${name}`, `/?festival=${festival}`, {
      open: async (p) => {
        await p.keyboard.press("Control+k");
        await p.getByRole("dialog", { name: "Search" }).waitFor();
        await p.keyboard.type("qzxvw gribble");
        await p.locator(".sp-main > .fest-behind canvas").first().waitFor();
      },
    }),
    // With a post half read ⌘K has two cards, and the drawing has the least room.
    page(`search-cards-${name}`, `/?festival=${festival}`, {
      storage: readBefore("crafting-a-parser-lexer", 42),
      open: async (p) => {
        await p.keyboard.press("Control+k");
        await p.locator(".sp-now .fest-behind canvas").nth(1).waitFor();
      },
    }),
    page(`series-${name}`, `/series/crafting-a-parser-in-rust?festival=${festival}`, { storage: readBefore("crafting-a-parser-lexer") }),
    page(`post-finished-${name}`, `/writing/crafting-a-parser-lexer?festival=${festival}`, {
      storage: readBefore("crafting-a-parser-lexer"),
      // The card comes when the end of the post is on the screen.
      open: async (p) => {
        await p.locator("main .fm").evaluate((end) => end.scrollIntoView({ block: "center" }));
        await p.locator("main .done .fmed").waitFor();
      },
    }),
    page(`not-found-${name}`, `/nothing-here?festival=${festival}`, { status: 404 }),
    page(`offline-${name}`, `/offline?festival=${festival}`),
  ];
};
const dressedAdmin = (festival) => {
  const name = festival.replaceAll("_", "-");
  return [
    admin(`library-${name}`, `/admin?festival=${festival}`),
    admin(`calendar-${name}`, `/admin/calendar?festival=${festival}`),
  ];
};

export const SCREENS = [
  page("home", "/"),
  // Every other screen is the site on a plain day (parity/plainSite.mjs).
  ...[...FESTIVALS, ...WORLDS].map((festival) =>
    page(`home-${festival.replaceAll("_", "-")}`, `/?festival=${festival}`),
  ),
  // The worlds share the code and the styles of these parts (`lib/festival/worldTools.ts`), so two stand for all.
  ...[...FESTIVALS, "quest", "slice"].flatMap(dressed),
  // A picture beside every title. All themes that have them share the room for it, so one stands for all.
  ...["/series", "/wiki", "/graph", "/discover", "/topics", "/topics/systems", "/til", "/glossary", "/guestbook", "/changelog", "/follow", "/status"].map((path) =>
    page(`picture${path.replaceAll("/", "-")}`, `${path}?festival=christmas`),
  ),
  // A halfway page: the header keeps only its line on the screen, with the sleigh on it.
  page("post-reading-christmas", `${MVCC}?festival=christmas`, {
    open: async (p) => {
      for (let step = 1; step <= 8; step++) await p.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), step * 300);
      await p.locator("html[data-chrome='away']").waitFor();
      await p.locator(".fest-behind canvas").first().waitFor();
    },
  }),
  page("post-christmas", `${MVCC}?festival=christmas`),
  page("writing", "/writing"),
  page("writing-since-visit", "/writing", { storage: { "folio-last-visit": JSON.stringify({ seen: Date.now() - 3 * 86_400_000, since: null }) } }),
  page("writing-none-saved", "/writing?state=saved"),
  page("jump-hint", "/", {
    widths: WIDE,
    open: async (p) => {
      // The key does nothing until the page listens for it.
      const strip = p.locator(".sk-jump");
      for (let tries = 0; tries < 10 && !(await strip.isVisible()); tries++) {
        await p.keyboard.press("g");
        await p.waitForTimeout(700);
      }
      await strip.waitFor();
    },
  }),
  page("post-diagrams", MVCC),
  // A drawing told in steps, at its second: the lit parts, the step's words and the foot.
  page("post-drawing-steps", "/writing/what-skip-locked-actually-does", {
    open: async (p) => {
      await p.locator(".pl:has(.flow) .pl-next").first().click();
      await p.locator(".pl:has(.flow) [data-lit]").filter({ visible: true }).first().waitFor();
    },
  }),
  // A drawing that follows its text, half way through: it has gone past its first paragraph and stays under the header.
  page("post-drawing-follows", "/writing/what-skip-locked-actually-does", {
    open: async (p) => {
      await p.locator(".al-step").nth(2).evaluate((step) => step.scrollIntoView({ block: "center" }));
      await p.locator(".al-rail > i.on").nth(1).waitFor();
      await p.locator(".along [data-lit]").filter({ visible: true }).first().waitFor();
    },
  }),
  // Instructions with the first step ticked off: a line that is done, and one that is not.
  page("post-steps", "/writing/what-skip-locked-actually-does", {
    open: async (p) => {
      const tick = p.locator(".steps-wrap .step-t").first();
      // The page scrolls smoothly, and a press on the way there lands on something else.
      await tick.evaluate((button) => button.scrollIntoView({ block: "center", behavior: "instant" }));
      await tick.click();
      await p.locator(".steps-top button").waitFor();
    },
  }),
  // A toy at work in its sealed frame, which has told the page how tall it is.
  page("post-toy", "/writing/what-skip-locked-actually-does", {
    open: async (p) => {
      const toy = p.locator("figure.toy");
      await toy.evaluate((figure) => figure.scrollIntoView({ block: "center", behavior: "instant" }));
      await toy.locator("iframe").contentFrame().getByRole("button", { name: "Take a job" }).first().click();
    },
  }),
  // The card of a link, which only resting on the link opens (holding it, without a mouse).
  page("post-link-card", "/writing/memory-ordering-in-practice", {
    open: async (p) => {
      const link = p.locator('.px a[href^="/writing/"]').first();
      await link.focus();
      if (await p.evaluate(() => !matchMedia("(hover: hover)").matches)) {
        const { x, y } = await link.boundingBox();
        await link.dispatchEvent("pointerdown", { clientX: x + 4, clientY: y + 4, bubbles: true });
      }
      await p.locator(".hc-link").waitFor();
    },
  }),
  page("post-code-project", "/writing/a-ring-buffer-file-by-file"),
  page("post-series-part", "/writing/lru-cache-arena-not-rc-refcell"),
  page("post-terminal", "/writing/real-terminal-output-not-paraphrased"),
  page("series", "/series"),
  page("series-one", "/series/caching-algorithms-in-rust"),
  page("topics", "/topics"),
  page("topic", "/topics/systems"),
  page("wiki", "/wiki"),
  page("graph", "/graph"),
  page("discover", "/discover"),
  page("status", "/status"),
  page("notes", "/til"),
  page("changelog", "/changelog"),
  page("glossary", "/glossary"),
  page("guestbook", "/guestbook"),
  // Both parts of Follow, which a phone shows as two pages, and each again with what a press adds: the series to pick from, and a
  // feed's newest entries with the bar of what is ticked.
  page("follow", "/follow"),
  page("follow-feeds", "/follow?by=feed"),
  page("follow-series", "/follow", {
    open: async (p) => {
      await p.getByRole("radio", { name: "One series" }).filter({ visible: true }).click();
      await p.locator(".fo-series").filter({ visible: true }).waitFor();
    },
  }),
  page("follow-feeds-picked", "/follow?by=feed", {
    open: async (p) => {
      await p.getByRole("checkbox", { name: "Take Everything" }).filter({ visible: true }).click();
      await p.locator(".fe-name").filter({ visible: true }).first().click();
      await p.locator(".fe-row[data-open]").filter({ visible: true }).waitFor();
    },
  }),
  page("offline", "/offline"),
  page("gone", "/gone", { status: 404 }),
  page("slow-down", "/slow-down"),
  page("login", "/admin/login"),

  ...[
    ["library", "/admin"],
    ["posts", "/admin/posts"],
    ["new-post", "/admin/new"],
    ["series-admin", "/admin/series"],
    ["wiki-admin", "/admin/wiki"],
    ["notes-admin", "/admin/til"],
    ["pages-admin", "/admin/pages"],
    ["calendar", "/admin/calendar"],
    ["analytics", "/admin/analytics"],
    ["analytics-server", "/admin/analytics/server"],
    // A seeded site has no model, which this one shows.
    ["analytics-ai-none", "/admin/analytics/ai"],
    ["guestbook-admin", "/admin/guestbook"],
    ["glossary-admin", "/admin/glossary"],
    ["images", "/admin/images"],
    ["trash", "/admin/trash"],
    ["assistant", "/admin/assistant"],
    ["assistant-inbox", "/admin/assistant/inbox"],
    ["assistant-changes", "/admin/assistant/changes"],
    ["assistant-memory", "/admin/assistant/memory"],
    ["extend", "/admin/extend"],
    ["health", "/admin/health"],
    ["screens", "/admin/screens"],
    ["tools", "/admin/tools"],
  ].map(([name, route]) => admin(name, route)),
  admin("analytics-server-errors", "/admin/analytics/server", { mock: SITE_ERRORS, open: (p) => p.locator(".ox-cut").first().waitFor() }),
  admin("analytics-ai", "/admin/analytics/ai", { mock: AI_USE, open: (p) => p.locator(".aiu-pl").waitFor() }),
  admin("analytics-ai-log", "/admin/analytics/ai?view=log&features=assistant,search,editor", { mock: AI_USE, open: (p) => p.locator(".aiu-lr").first().waitFor() }),
  admin("analytics-speed", "/admin/analytics/speed", { mock: SPEED_USE, open: (p) => p.locator(".spd-chart").waitFor() }),
  admin("analytics-speed-log", "/admin/analytics/speed?view=log&shown=slow", { mock: SPEED_USE, open: (p) => p.locator(".aiu-lr").first().waitFor() }),
  admin("analytics-speed-log-line", "/admin/analytics/speed?view=log", {
    mock: SPEED_USE,
    open: async (p) => {
      await p.locator(".aiu-lr").first().click();
      await p.locator(".spd-steps").waitFor();
    },
  }),
  admin("analytics-ai-log-line", "/admin/analytics/ai?view=log", {
    mock: AI_USE,
    open: async (p) => {
      await p.locator(".aiu-lr").first().click();
      await p.locator(".aiu-stp").waitFor();
    },
  }),
  admin("assistant-changes-ticked", "/admin/assistant/changes", {
    mock: CHANGE_LIST,
    open: async (p) => {
      await p.getByRole("checkbox", { name: /^Shorten the part/ }).click();
      await p.getByRole("button", { name: "Take it too" }).waitFor();
    },
  }),
  admin("assistant-files", "/admin/assistant", { mock: HEARING, open: attachFiles }),
  admin("assistant-pointing", "/admin/assistant", { mock: HEARING, open: pointAtParts }),
  admin("assistant-asking", "/admin/assistant", { mock: HEARING, open: askForBlocks }),
  admin("assistant-every-block", "/admin/assistant", { mock: HEARING, open: everyBlock }),
  admin("assistant-blocks-coming", "/admin/assistant", { mock: BLOCKS_THREAD, storage: { "genuine:assistant.thread": "blocks" }, open: openBlocks(BLOCKS_ANSWER.slice(0, 1), ".ag-place.wait .cz-pic") }),
  admin("assistant-blocks-made", "/admin/assistant", { mock: BLOCKS_THREAD, storage: { "genuine:assistant.thread": "blocks" }, open: openBlocks(BLOCKS_ANSWER, ".ag-place .ag-drawn .nv-render *") }),
  admin("assistant-listening", "/admin/assistant", {
    mock: HEARING,
    open: async (p) => {
      await p.locator('.cz [aria-label="Speak your message"]').click();
      await p.locator('.cz [aria-label="Done speaking"]').waitFor();
    },
  }),
  admin("editor", EDITOR),
  admin("settings", "/admin/settings", { widths: [DESKTOP, PHONE] }),
  ...["account", "agents", "appearance", "backup", "comments", "deploy", "device", "featured", "features", "feeds", "festivals", "history", "home", "insights", "media", "navigation", "newsletter", "notice", "notifications", "packs", "publish", "reading", "redirects", "sample-content", "search", "security", "site", "tags", "time", "topics", "workflows", "writing"].map(settings),
  admin("assistant-dock-christmas", "/admin?festival=christmas", {
    widths: [DESKTOP],
    storage: { "genuine:assistant.dock": "open", "genuine:assistant.dock.mode": "docked", "genuine:assistant.dock.width": "380" },
    mock: { "/api/admin/ai/features": { features: [{ feature: "agent", on: true }] } },
    open: (p) => p.locator(".ag-wl > .fest-layer canvas").first().waitFor(),
  }),
  ...[...FESTIVALS, "quest", "slice"].flatMap(dressedAdmin),
  // Every festival draws the same parts there, so two stand for all: snow lies on an edge, and ice goes round a panel.
  ...["christmas", "winter"].flatMap((festival) => [
    admin(`settings-${festival}`, `/admin/settings/publish?festival=${festival}`),
    admin(`analytics-${festival}`, `/admin/analytics/server?festival=${festival}`),
    admin(`extend-${festival}`, `/admin/extend?festival=${festival}`),
  ]),
  admin("editor-christmas", "/admin/edit/lru-cache-arena-not-rc-refcell?festival=christmas"),
  admin("settings-packs-servers", "/admin/settings/packs", {
    widths: [DESKTOP, PHONE],
    mock: TOOL_SERVERS,
    open: async (p) => {
      await p.getByRole("button", { name: "Change" }).first().click();
      await p.locator(".sv-tools").waitFor();
    },
  }),
  // The save bar shows once a field has changed; the change is not saved.
  admin("settings-save-bar", "/admin/settings/site", {
    widths: [DESKTOP, PHONE],
    open: async (p) => {
      await p.fill("#site-name-input", "Another name");
      await p.waitForSelector("[data-tile=save-bar]");
    },
  }),
  // Scenery for the whole year picked, so it has the seasons' days and its own pictures.
  admin("settings-festivals-scenery", "/admin/settings/festivals", {
    widths: [DESKTOP, PHONE],
    open: (p) => p.locator("#set-festival-between .thc", { hasText: "Space opera" }).click(),
  }),
  admin("settings-festivals-turns", "/admin/settings/festivals", {
    widths: [DESKTOP, PHONE],
    open: (p) => p.locator(".thc-turns > button").click(),
  }),
  // The festivals whose dates are not two days of the year.
  ...["Easter", "Night sky", "Chinese New Year"].map((festival) =>
    admin(`settings-festivals-${festival.toLowerCase().replace(" ", "-")}`, "/admin/settings/festivals", {
      widths: [DESKTOP, PHONE],
      open: (p) => p.locator(".fst-pick", { hasText: festival }).click(),
    }),
  ),
  // A switch of a theme's part turns the slideshow to a screen that shows it.
  admin("settings-festivals-part", "/admin/settings/festivals", {
    widths: [DESKTOP, TABLET, PHONE],
    open: async (p) => {
      await p.getByRole("switch", { name: "Line beside a series" }).click();
      await p.waitForSelector(".fst-stage iframe.on[title^=Series]");
    },
  }),
  // One screen for each tab of the AI settings.
  ...["overview", "models", "helps", "writing", "permissions", "data"].map((tab) => admin(`settings-ai-${tab}`, `/admin/settings/ai?tab=${tab}`, { widths: [DESKTOP, PHONE] })),

  admin("settings-ai-model-list", "/admin/settings/ai?tab=models", {
    widths: [DESKTOP, PHONE],
    mock: MODELS_OF_TWO(false),
    open: async (p) => {
      await p.locator("#ai-model-input").click();
      await p.locator(".k-menu .k-opt", { hasText: "light-3.1-flash" }).waitFor();
    },
  }),
  admin("settings-ai-auto", "/admin/settings/ai?tab=models", {
    widths: [DESKTOP, PHONE],
    mock: MODELS_OF_TWO(false),
    open: async (p) => {
      await p.locator(".set-jobs li").first().waitFor();
      await p.locator("#set-ai-own-work").scrollIntoViewIfNeeded();
    },
  }),
  admin("settings-ai-prices", "/admin/settings/ai?tab=models#set-ai-prices", {
    widths: [DESKTOP, PHONE],
    mock: MODELS_OF_TWO(false),
    open: async (p) => {
      await p.locator("#set-ai-prices .k-err").waitFor();
      await p.locator("#set-ai-prices").scrollIntoViewIfNeeded();
    },
  }),
  admin("settings-ai-model-of-many", "/admin/settings/ai?tab=models", {
    widths: [DESKTOP, PHONE],
    mock: MODELS_OF_MANY(),
    open: async (p) => {
      await p.locator("#set-ai-fast-model .set-err", { hasText: "has no tools" }).waitFor();
      await p.locator("#ai-fast-model-input").click();
      await p.locator(".k-menu input").fill("maker");
      await p.locator(".k-menu .k-opt", { hasText: "no pictures · no tools" }).waitFor();
    },
  }),
  admin("settings-ai-model-retired", "/admin/settings/ai?tab=models", {
    widths: [DESKTOP, PHONE],
    mock: MODELS_OF_TWO(true),
    open: async (p) => {
      await p.locator("#set-ai-fast-model .set-err").waitFor();
      await p.locator("#set-ai-fast-model").scrollIntoViewIfNeeded();
    },
  }),

  ...beside("home", "/"),
  ...beside("writing", "/writing"),
  ...beside("post", MVCC),
  ...ZEN,
  ...beside("graph", "/graph"),
  ...beside("library", "/admin"),
  // From one card up, more than fit, and the rest opened; on a phone the line opens to the cards.
  ...[1, 2, 4, 7].map((count) => admin(`needs-a-look-${count}`, "/admin", { mock: needsALook(count), open: openNeeds })),
  ...beside("needs-a-look", "/admin", needsALook(7)),
  ...beside("analytics", "/admin/analytics"),
  ...beside("analytics-ai", "/admin/analytics/ai", AI_USE),
  ...beside("analytics-ai-log", "/admin/analytics/ai?view=log", AI_USE),
  ...beside("analytics-speed", "/admin/analytics/speed", SPEED_USE),
  ...beside("analytics-speed-log", "/admin/analytics/speed?view=log", SPEED_USE),
  ...beside("calendar", "/admin/calendar"),
  ...beside("editor", EDITOR),

  page("reader-contents", MVCC, {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".rdr-bar .rdr-ib").first().click();
      await p.locator("[data-drawer='left']").waitFor();
    },
  }),
  page("reader-related", MVCC, {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".rdr-bar .rdr-ib").last().click();
      await p.locator("[data-drawer='right']").waitFor();
    },
  }),
  page("reader-next", MVCC, {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".rdr-next").scrollIntoViewIfNeeded();
    },
  }),
  page("reader-listen", MVCC, {
    widths: [PHONE],
    open: async (p) => {
      await readingThen("open-reading-menu", "This article", "Listen", "Listen")(p);
      await p.getByRole("dialog", { name: "Listen" }).getByRole("button", { name: "Play" }).click();
      await p.keyboard.press("Escape");
      await p.locator(".rdr-player").waitFor();
    },
  }),
  page("reader-text", MVCC, { widths: [PHONE], open: reading("open-reading-settings", "Text and page") }),
  page("reader-text-more", MVCC, { widths: [PHONE], open: readingThen("open-reading-settings", "Text and page", "More reading settings", "Reading settings") }),
  page("reader-menu", MVCC, { widths: [PHONE], open: reading("open-reading-menu", "This article") }),
  page("reader-look", MVCC, { widths: [PHONE], open: readingThen("open-reading-menu", "This article", "Theme and accent", "Theme and accent") }),
  page("reader-highlights", MVCC, { widths: [PHONE], open: readingThen("open-reading-menu", "This article", "My highlights", "My highlights") }),
  page("reader-companion", MVCC, { widths: [PHONE], open: readingThen("open-reading-menu", "This article", "Reading companion", "Reading companion") }),
  page("article-menu", MVCC, {
    widths: WIDE,
    open: async (p) => {
      await p.locator(".rdl-fab").click();
      await p.getByRole("menu", { name: "This article" }).waitFor();
    },
  }),
  page("reading-settings", MVCC, {
    widths: WIDE,
    open: async (p) => {
      await p.locator(".rdl-fab").click();
      await p.getByRole("menuitem", { name: "Text and page" }).click();
      await p.locator(".rdl-panel:not(.rdl-menu)").waitFor();
    },
  }),
  page("article-listen", MVCC, {
    widths: WIDE,
    open: async (p) => {
      await p.locator(".rdl-fab").click();
      await p.getByRole("menuitem", { name: "Listen" }).click();
      await p.getByRole("button", { name: "Back to Reading tools" }).waitFor();
    },
  }),
  page("appearance", "/", {
    widths: WIDE,
    open: async (p) => {
      await p.keyboard.press("Control+Shift+L");
      await p.getByRole("dialog", { name: "Appearance" }).waitFor();
    },
  }),
  page("appearance-scenery", "/", {
    widths: WIDE,
    open: async (p) => {
      await letReadersChoose(p);
      await p.keyboard.press("Control+Shift+L");
      await p.locator(".thp-now").click();
      await p.getByRole("dialog", { name: "Scenery" }).waitFor();
    },
  }),
  // The font of every page is the reader's choice, and Mono has the widest letters of the four.
  ...[["home", "/"], ["articles", "/writing"], ["series", "/series"], ["topics", "/topics"], ["wiki", "/wiki"], ["discover", "/discover"], ["post", MVCC]].map(([name, path]) => page(`mono-${name}`, path, { storage: { readingPrefs: JSON.stringify({ fontFamily: "mono" }) } })),
  // A phone's button in the header: what a desktop keeps in its header and footer.
  page("you-sheet", "/", { widths: [PHONE], open: openYou() }),
  page("you-look", "/", { widths: [PHONE], open: openYou("Theme, motion and comfort", "Theme and accent") }),
  page("you-scenery", "/", {
    widths: [PHONE],
    open: async (p) => {
      await letReadersChoose(p);
      await openYou("Theme, motion and comfort", "Theme and accent")(p);
      await p.locator(".thp-now").click();
      await p.getByRole("dialog", { name: "Scenery" }).waitFor();
    },
  }),
  // The areas' tabs are pages one swipe apart on a phone; the first of each area is a row above.
  page("articles-most", "/writing?at=most", { widths: [PHONE] }),
  page("wiki-recent", "/wiki?view=recent", { widths: [PHONE] }),
  page("wiki-index", "/wiki?view=a-z", { widths: [PHONE] }),
  page("explore-start", "/graph?at=start", { widths: [PHONE] }),
  page("explore-more", "/graph?at=more", { widths: [PHONE] }),
  page("articles-filter", "/writing", {
    widths: [PHONE],
    open: async (p) => {
      await p.getByRole("button", { name: "All posts" }).click();
      await p.getByRole("dialog").waitFor();
    },
  }),
  page("articles-months", "/writing", {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".pa-month").last().scrollIntoViewIfNeeded();
      await p.getByRole("button", { name: /Jump to a month$/ }).click();
      await p.getByRole("dialog", { name: "Jump to a month" }).waitFor();
    },
  }),
  ...["Cards", "Timeline"].map((view) =>
    page(`articles-${view.toLowerCase()}`, "/writing", { widths: [PHONE], open: (p) => p.getByRole("group", { name: "Layout" }).getByRole("button", { name: view }).click() }),
  ),
  // The left column as a drawer, on a screen between a phone and a laptop.
  page("graph-modes", "/graph", {
    widths: [TABLET],
    open: async (p) => {
      await p.locator(".gr-modes-open").click();
      await p.locator(".gr-lay.open").waitFor();
    },
  }),
  page("graph-neighbours", "/graph", {
    widths: [PHONE],
    open: async (p) => {
      await p.getByRole("button", { name: "Neighbours" }).click();
      await p.locator(".xp-fold[data-open] li").first().waitFor();
    },
  }),
  page("series-follow", "/series/caching-algorithms-in-rust", {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".sq-acts .sr-follow button").click();
      await p.getByRole("dialog", { name: "Follow series" }).waitFor();
    },
  }),
  admin("notifications", "/admin", { mock: BELL, open: openBell }),
  admin("assistant-waiting", "/admin", { mock: WAITING, open: openWaiting }),
  admin("assistant-closed", "/admin", { mock: WAITING, open: closeWaiting }),
  admin("assistant-cut-off", "/admin/assistant", {
    mock: CUT_OFF,
    storage: { "genuine:assistant.thread": "cut-off" },
    open: async (p) => {
      await p.getByText("This answer was not finished").waitFor();
      await p.getByText("That answer was not finished").waitFor();
    },
  }),
  admin("assistant-covers", "/admin/assistant", {
    mock: COVERS_OFFERED,
    storage: { "genuine:assistant.thread": "covers" },
    open: (p) => p.getByRole("group", { name: "Covers for How a B-tree survives a crash" }).locator(".th [data-motif]").nth(2).waitFor(),
  }),
  admin("assistant-compare", "/admin/assistant", {
    mock: THREE_WAYS,
    storage: { "genuine:assistant.thread": "ways" },
    open: async (p) => {
      await p.getByRole("button", { name: "Compare", exact: true }).click();
      await p.getByRole("button", { name: "Stay with this one" }).waitFor();
      await p.getByText("before this is the same in both").click();
    },
  }),
  admin("assistant-reply", "/admin/assistant", {
    mock: REPLIED,
    storage: { "genuine:assistant.thread": "beef0001" },
    open: async (p) => {
      await openReplied(p);
      await selectWords(p);
      await p.getByRole("button", { name: "Reply", exact: true }).click();
      await p.getByText("Replying to", { exact: true }).waitFor();
      await selectWords(p);
      await p.getByRole("button", { name: "Reply", exact: true }).waitFor();
    },
  }),
  admin("assistant-reply-back", "/admin?agent=beef0001", {
    mock: REPLIED,
    open: async (p) => {
      await openReplied(p);
      await p.getByRole("button", { name: /^Replying to: / }).click();
      await p.getByRole("button", { name: "Back to where you were" }).waitFor();
    },
  }),
  admin("assistant-rated", "/admin/assistant", {
    mock: { ...REPLIED, "/api/admin/agent/runs/re-2/rating": { rule: { state: "asked", text: "Keep answers short: two or three sentences, no lists or headings, more only when asked.", reasons: ["Too long"], answers: 3 } } },
    storage: { "genuine:assistant.thread": "beef0001" },
    open: async (p) => {
      await openReplied(p);
      await rateLast(p, "Too long");
      await p.getByRole("button", { name: "Make it a rule" }).waitFor();
    },
  }),
  admin("assistant-rated-wrong", "/admin?agent=beef0001", {
    mock: { ...REPLIED, "/api/admin/agent/runs/re-2/rating": { rule: null } },
    open: async (p) => {
      await openReplied(p);
      await rateLast(p, "This was wrong");
      await p.getByRole("textbox", { name: "What was wrong" }).fill("It named the wrong post, and the number is from the year before.");
      await p.getByRole("button", { name: "Remember it" }).waitFor();
    },
  }),
  admin("assistant-search", "/admin/assistant", {
    mock: FOUND_CHATS,
    open: async (p) => {
      await searchChats("has:drawing is:wrong after:30d has:")(p);
      await p.locator(".k-menu .k-opt", { hasText: "A change it made" }).waitFor();
    },
  }),
  admin("assistant-search-nothing", "/admin/assistant", {
    mock: { ...FOUND_CHATS, "/api/admin/agent/threads?*": [] },
    open: async (p) => {
      await searchChats("has:drawing is:waiting retries that never end ")(p);
      await p.getByText("No chat has all of this").waitFor();
    },
  }),
  admin("pinned-answers", "/admin", { mock: PINNED_ANSWERS, open: (p) => p.getByRole("button", { name: /Which links are broken/ }).first().scrollIntoViewIfNeeded() }),
  admin("assistant-redrawn", "/admin", { mock: REDRAWN, open: openRedrawn }),
  admin("assistant-toy", "/admin", {
    mock: TOY_OFFERED,
    open: async (p) => {
      await p.locator("button.ag-ask").first().click();
      await p.locator(".ag-drawn").getByText("Works with the keyboard").waitFor();
      await p.getByText("What it is written as").click();
    },
  }),
  admin("assistant-accepted", "/admin", { mock: WAITING, open: acceptWaiting }),
  admin("read-finished", "/admin", readFinished()),
  admin("read-finished-changes", "/admin", readFinished((p) => p.getByRole("button", { name: "Changes", exact: true }).click())),
  admin("read-finished-applied", "/admin", readFinished(async (p) => {
    await p.getByRole("button", { name: "Keep", exact: true }).click();
    await p.getByRole("button", { name: /^Apply/ }).click();
    await p.getByRole("button", { name: "Undo all" }).waitFor();
  })),
  admin("notification-whole", "/admin", {
    mock: BELL,
    open: async (p) => {
      await openBell(p);
      await p.getByRole("button", { name: /A series plan/ }).click();
      await p.locator(".nt-read .ag-ans").first().waitFor();
    },
  }),
  admin("series-row-menu", "/admin/series", {
    widths: [PHONE],
    open: async (p) => {
      await p.locator(".lb-ph-row .lb-ph-more").first().click();
      await p.getByRole("dialog").waitFor();
    },
  }),
  admin("turn-into", WITH_FACTS, { open: openTurnInto }),
  admin("turned-into", WITH_FACTS, {
    open: async (p) => {
      await openTurnInto(p);
      await p.getByRole("menuitem", { name: "Matrix" }).click();
      await p.getByRole("button", { name: "Accept" }).waitFor();
    },
  }),
  page("guestbook-unfilled", "/guestbook", {
    open: async (p) => {
      // On a phone the page to sign opens from a button of the same name.
      if (p.viewportSize().width <= PHONE) await p.getByRole("button", { name: "Sign the book" }).click();
      await p.getByRole("textbox", { name: "Note" }).fill("Hello");
      await p.getByRole("button", { name: "Sign the book" }).last().click();
      await p.getByText("This is still empty.").waitFor();
    },
  }),
  page("search", "/", {
    open: async (p) => {
      await p.keyboard.press("Control+k");
      await p.getByRole("dialog", { name: "Search" }).waitFor();
      await p.keyboard.type("rust");
    },
  }),
  admin("search-ask", "/", {
    mock: { "/api/admin/ai/availability": ASSISTANT_READY, "/api/admin/ai/features": { features: [{ feature: "agent", on: true }] } },
    open: async (p) => {
      await p.keyboard.press("Control+k");
      // ⇥ asks the assistant only once the page knows its owner; before that it turns the results tabs, as it does for a reader.
      await p.getByRole("dialog", { name: "Search" }).locator(".sp-ask").first().waitFor();
      await p.keyboard.press("Tab");
      await p.getByRole("listbox", { name: "What the assistant can do" }).waitFor();
    },
  }),
  admin("search-go-on", "/", { mock: KEPT_THREAD, open: openKept }),
  admin("settings-unread", "/admin/settings/home", {
    widths: [DESKTOP, PHONE],
    open: async (p) => {
      await p.route("**/api/home-layout", (route) => route.fulfill({ status: 500, json: { error: "Something went wrong on the server. Try again in a moment." } }));
      await p.reload();
      await p.getByText("These settings could not be loaded").waitFor();
    },
  }),
  admin("waiting-library", "/admin", { open: heldBack("**/api/admin/docs") }),
  admin("waiting-calendar", "/admin/calendar", { widths: [DESKTOP, PHONE], open: heldBack("**/api/admin/docs") }),
  admin("waiting-analytics", "/admin/analytics", { open: heldBack("**/api/admin/analytics/**") }),
  admin("waiting-settings", "/admin/settings/home", { widths: [DESKTOP, PHONE], open: heldBack("**/api/home-layout") }),
  admin("waiting-newsletter", "/admin/settings/newsletter", { widths: [DESKTOP, PHONE], open: heldBack("**/api/admin/newsletter/**", "**/api/admin/subscribers*") }),
  admin("long-titles-library", "/admin", { widths: [DESKTOP, PHONE], open: longTitles }),
  admin("long-titles-calendar", "/admin/calendar", { widths: [DESKTOP, PHONE], open: longTitles }),
  admin("long-titles-tools", "/admin/tools", { widths: [DESKTOP, PHONE], open: longTitles }),
  admin("pictures-unread", "/admin/images", {
    widths: [DESKTOP, PHONE],
    open: async (p) => {
      const picture = (n) => ({ url: `/api/media/gone-${n}.png`, original_name: `diagram-${n}.png`, byte_size: 41_000, unused: n % 2 === 0, created_at: "2026-12-01T10:00:00Z", places: n % 2 });
      await p.route("**/api/admin/media", (route) => route.fulfill({ json: [1, 2, 3, 4].map(picture) }));
      await p.route("**/api/media/gone-*", (route) => route.fulfill({ status: 404, body: "" }));
      await p.reload();
      await p.locator(".ad-med img[data-unread]").first().waitFor();
    },
  }),
  admin("search-failed", "/", {
    mock: KEPT_THREAD,
    open: async (p) => {
      await openKept(p, FAILED_ANSWER);
      await p.getByRole("option", { name: /Tighten the opening/ }).click();
      await p.getByRole("button", { name: "Retry" }).waitFor();
    },
  }),
  admin("search-change", "/", {
    mock: KEPT_THREAD,
    open: async (p) => {
      await openKept(p);
      await p.getByRole("option", { name: /Tighten the opening/ }).click();
      await p.getByRole("button", { name: "Accept" }).waitFor();
    },
  }),
  admin("search-actions", "/", {
    open: async (p) => {
      await p.keyboard.press("Control+k");
      await p.getByRole("dialog", { name: "Search" }).waitFor();
      await p.keyboard.type("rust");
      await p.getByRole("option").first().waitFor();
      await p.keyboard.press("Control+k");
      await p.getByRole("listbox", { name: "Actions" }).waitFor();
    },
  }),
  admin("search-schedule", "/", {
    open: async (p) => {
      await p.keyboard.press("Control+k");
      await p.getByRole("dialog", { name: "Search" }).waitFor();
      await p.keyboard.type("schedule a post");
      await p.getByRole("option", { name: /Schedule a post/ }).first().click();
      await p.getByLabel("Post to schedule").waitFor();
    },
  }),
  page("shortcuts", "/", {
    widths: WIDE,
    open: async (p) => {
      await p.keyboard.press("?");
      await p.getByRole("dialog").first().waitFor();
    },
  }),
  admin("editor-change-settings", EDITOR, {
    widths: [DESKTOP, PHONE],
    mock: {
      "/api/admin/ai/availability": MODEL_READY,
      "/api/admin/ai/edit-fields": { kind: "document", proposals: ["title", "summary"].map((field) => ({ field, label: field, before: "A long line", after: "A line" })), unchanged: ["tags"], rejected: [], attempts: 1, model: "test" },
    },
    open: async (p) => {
      await openInspector(p, { tab: /^Document/, sheet: "Details" });
      await p.getByRole("combobox", { name: "Find a setting, or say what to change" }).fill("make it shorter please");
      await p.getByRole("button", { name: "Ask ↵" }).click();
      await p.getByRole("button", { name: "Apply 2 to the form" }).waitFor();
    },
  }),
  // The Document and Checks tabs with every section open, in the panel and in the phone's sheet.
  admin("editor-document", EDITOR, {
    widths: [DESKTOP, PHONE],
    mock: { "/api/admin/ai/availability": MODEL_READY },
    open: (p) => openInspector(p, { tab: /^Document/, sheet: "Details" }),
  }),
  admin("editor-checks", EDITOR, {
    widths: [DESKTOP, PHONE],
    mock: { "/api/admin/ai/availability": MODEL_READY },
    open: (p) => openInspector(p, { tab: /^Checks/, sheet: "Checks" }),
  }),
  // A paragraph beside the one another part says nearly the same way, from its note in Checks.
  admin("editor-repeated-part", "/admin/edit/writing-a-lock-free-queue-from-scratch", {
    widths: [DESKTOP, PHONE],
    mock: {
      "/api/admin/docs/reclaiming-memory-hazard-pointers-vs-epochs/open": {
        slug: "reclaiming-memory-hazard-pointers-vs-epochs",
        title: "Reclaiming memory: hazard pointers vs epochs",
        body_markdown:
          "This part starts with the smallest broken loop, shows exactly how it breaks, fixes it, and then builds the queue most real libraries are descended from: the Michael–Scott queue, with its odd but essential step where one thread finishes another thread's work.",
      },
    },
    open: async (p) => {
      await openInspector(p, { tab: /^Checks/, sheet: "Checks" });
      await p.locator(".ed-sheet:visible").getByRole("button", { name: /Clarity/ }).click();
      await p.getByRole("button", { name: /compare$/i }).click();
      await p.getByRole("dialog", { name: /the same as part 2/ }).waitFor();
    },
  }),
  admin("editor-writing-tip", "/admin/edit/writing-a-lock-free-queue-from-scratch", {
    open: async (p) => {
      await p.locator(".ProseMirror [data-message]").first().click();
      await p.getByRole("menuitem", { name: "Turn off this rule" }).waitFor();
    },
  }),
  admin("editor-slash-menu", EDITOR, {
    widths: [DESKTOP, PHONE],
    explore: true,
    open: async (p) => {
      await p.locator(".ProseMirror > p").first().click();
      await p.keyboard.press("End");
      await p.keyboard.press("Enter");
      await p.keyboard.type("/");
      await p.getByRole("listbox").last().waitFor();
    },
  }),
  admin("editor-selection", EDITOR, {
    widths: [DESKTOP, PHONE],
    explore: true,
    open: async (p) => {
      await p.locator(".ProseMirror > p").first().dblclick();
      await p.getByRole("toolbar").last().waitFor();
    },
  }),
  admin("editor-block-menu", EDITOR, {
    widths: [DESKTOP],
    explore: true,
    open: async (p) => {
      await p.locator(".ProseMirror > p").first().click({ button: "right" });
      await p.getByRole("menu").last().waitFor();
    },
  }),
  admin("editor-blocks-selected", EDITOR, {
    // Dragged from the margin into the second block, which leaves the bar for several blocks up.
    open: async (p) => {
      const second = p.locator(".ed-ws .ProseMirror > *").nth(1);
      await second.scrollIntoViewIfNeeded();
      const box = await second.boundingBox();
      await p.mouse.move(box.x - 8, box.y - 40);
      await p.mouse.down();
      await p.mouse.move(box.x + 60, box.y + 20, { steps: 4 });
      await p.getByRole("toolbar", { name: "Selected blocks" }).waitFor();
      await p.mouse.up();
    },
  }),
  admin("editor-ai", EDITOR, {
    widths: [DESKTOP],
    open: async (p) => {
      await p.getByRole("tab", { name: /^AI/ }).click();
    },
  }),
  // The bar over a selected block, and the box its Ask opens under the block; a seeded site has no model, so its answers are mocked.
  admin("editor-block-bar", `/admin/edit/${MVCC.split("/").pop()}`, {
    mock: { "/api/admin/ai/availability": MODEL_READY },
    open: async (p) => {
      await p.locator(".nv-dir").first().click();
      await p.locator(".ed-bar button.ask").click();
      await p.locator(".it-box").waitFor();
    },
  }),
  // The small chat under a paragraph: three versions, then one of them improved, with two of them side by side where there is room.
  ...[["editor-ask-text", false], ["editor-ask-compare", true]].map(([name, beside]) => admin(name, EDITOR, {
    explore: !beside,
    widths: beside ? [DESKTOP, LAPTOP] : undefined,
    mock: { "/api/admin/ai/availability": MODEL_READY, "/api/admin/ai/compose": textAnswer },
    open: async (p) => {
      await keepNoEdits(p);
      await p.locator(".ed-ws .ProseMirror > p").first().click({ timeout: 30_000 });
      await p.keyboard.press("Escape");
      await p.locator(".ed-run button", { hasText: "Ask" }).click();
      await p.getByRole("button", { name: "Three versions" }).click();
      await p.getByRole("button", { name: "Keep version 1" }).waitFor();
      await p.locator(".it-in input").fill("Keep the second sentence as I had it");
      await p.locator(".it-in button.go").click();
      await p.locator(".it-box p.ai").nth(1).waitFor();
      if (beside) await p.getByRole("button", { name: "Compare", exact: true }).click();
    },
  })),
  // What waits at two items whose boxes are closed, and the count of them above the page.
  admin("editor-ask-ready", EDITOR, {
    mock: { "/api/admin/ai/availability": MODEL_READY, "/api/admin/ai/compose": textAnswer },
    open: async (p) => {
      for (const number of [0, 1]) {
        await p.locator(".ed-ws .ProseMirror > p").nth(number).click({ timeout: 30_000 });
        await p.keyboard.press("Escape");
        await p.locator(".ed-run button", { hasText: "Ask" }).click();
        await p.locator(".it-box").getByRole("button", { name: "Shorten" }).click();
        await p.getByRole("button", { name: "Keep version 1" }).waitFor();
        await p.locator(".it-box").getByRole("button", { name: "Close" }).click();
      }
      await p.locator(".it-wait").filter({ visible: true }).waitFor();
    },
  }),
  // A block's code in the large window, its preview beside it.
  admin("editor-code-window", `/admin/edit/${MVCC.split("/").pop()}`, {
    open: async (p) => {
      await p.locator(".nv-dir").first().click();
      await p.keyboard.press("ControlOrMeta+Shift+E");
      await p.locator(".ed-cw").waitFor();
    },
  }),
  // A chart's settings: the Block tab, or on a phone the sheet. The chart is inserted, as no seeded post has one, and not saved.
  admin("editor-block-settings", EDITOR, {
    explore: true,
    open: async (p) => {
      await keepNoEdits(p);
      await p.locator(".ProseMirror > p").last().click();
      await p.keyboard.press("End");
      await p.keyboard.press("Enter");
      await p.keyboard.type("/chart");
      await p.keyboard.press("Enter");
      const chart = p.locator(".nv-dir:has(.chart)").last();
      await chart.scrollIntoViewIfNeeded();
      await chart.click({ position: { x: 24, y: 24 } });
      await p.locator(".ed-bar button[aria-haspopup=menu]").last().click();
      await p.getByRole("menuitem", { name: "Block settings" }).click();
      await p.locator('[data-cell="1:1"]').click();
    },
  }),
  // Typing on a card, with its buttons and the place to add one. The grid is inserted, as above, and not saved.
  admin("editor-card-words", EDITOR, {
    explore: true,
    open: async (p) => {
      await keepNoEdits(p);
      await p.locator(".ProseMirror > p").last().click();
      await p.keyboard.press("End");
      await p.keyboard.press("Enter");
      await p.keyboard.type("/coverage");
      await p.keyboard.press("Enter");
      const grid = p.locator(".nv-dir:has(.coverage-grid)").last();
      await grid.scrollIntoViewIfNeeded();
      await grid.locator("[data-word]").first().click();
      await grid.locator(".cw-tools").waitFor();
    },
  }),
  // A matrix with whole sentences in its first column, and a row in use whose buttons must cover no words.
  admin("editor-matrix-words", "/admin/edit/what-a-tls-1-3-handshake-proves", {
    open: async (p) => {
      await p.locator(".comm-matrix-wrap td").filter({ hasText: "Certificate chain plus" }).first().click();
      await p.locator(".cw-tools").waitFor();
    },
  }),
  // A drawing's ask box, opened by tapping one of its boxes, with the changes of a (mocked) answer waiting for their ticks.
  admin("editor-ask-drawing", "/admin/edit/what-skip-locked-actually-does", {
    mock: {
      "/api/admin/ai/availability": MODEL_READY,
      "/api/admin/ai/compose": comparedAnswer(DRAWING_ANSWER, /reaper/),
    },
    open: async (p) => {
      await p.locator('.fa-figure [data-part="node-claimed"]').filter({ visible: true }).first().click();
      await p.locator(".it-in input").fill("What if the worker crashes?");
      await p.locator(".it-in button.go").click();
      await p.locator(".it-box .ticks").waitFor();
      await p.locator(".it-box .ticks .k-check").first().click();
    },
  }),
  // A drawing in steps, opened at the step an answer changed.
  admin("editor-ask-sequence", "/admin/edit/what-skip-locked-actually-does", {
    mock: {
      "/api/admin/ai/availability": MODEL_READY,
      "/api/admin/ai/compose": comparedAnswer(linesAnswer({ words: "Say what the reader should look at in the second step", edits: [{ do: "caption", step: 2, text: "Look at the second job: nobody waits for the first one any more" }] }), /Look at the second job/),
    },
    open: async (p) => {
      await p.locator(".fa-lines .pl-h").first().click({ timeout: 30_000 });
      await p.locator(".ed-bar button.ask").click();
      await p.locator(".it-sugs .sug", { hasText: "Make it clearer" }).click();
      await p.locator(".it-box .ticks").waitFor();
    },
  }),
  // The ask box while the owner's setting keeps the text around a block from the model.
  admin("editor-ask-private", "/admin/edit/what-skip-locked-actually-does", {
    mock: { "/api/admin/ai/availability": { ...MODEL_READY, selection_only: true, section_with_block: false } },
    open: async (p) => {
      await p.locator(".fa-lines .pl-h").first().click({ timeout: 30_000 });
      await p.locator(".ed-bar button.ask").click();
      await p.getByRole("button", { name: "Let it read this section" }).waitFor();
    },
  }),
  // Cases put to a code block: one breaks it and one could not be run, with a change that holds drawn in the block.
  admin("editor-cases", EDITOR, {
    mock: {
      "/api/admin/ai/availability": MODEL_READY,
      "/api/admin/code/status": { available: true, reason: null },
      "/api/admin/code/cases": [
        { name: "More asked for than there are", input: "3 entries, capacity 10", trial: {} },
        { name: "Nothing in it", input: "0 entries", trial: {} },
        { name: "Two readers at once", input: "", cannot: "It needs a database, and the sandbox has none." },
      ],
      "/api/admin/code/cases/try": ({ case: one }) => (one.cannot ? { outcome: "not_run", says: one.cannot } : one.name === "Nothing in it" ? { outcome: "returned", says: "Returns an empty list" } : { outcome: "broke", says: "Panics: range end index 10 out of range for slice of length 3" }),
      "/api/admin/code/cases/fix": ({ code }) => ({ round: 1, rounds_left: 2, state: "passes", code: `// Never more than there are.\n${code}`, failure: null }),
    },
    open: async (p) => {
      await p.locator("figure.cb").filter({ hasText: "fn " }).first().locator("code").click({ timeout: 30_000, position: { x: 8, y: 8 } });
      await p.locator(".ed-bar button.ask").click();
      await p.locator(".it-sugs .all").click();
      await p.getByRole("menuitem", { name: "Missing cases" }).click();
      await p.getByRole("button", { name: "Fix the one that breaks" }).click();
      await p.getByRole("button", { name: "Use this fix and try again" }).waitFor();
    },
  }),
  // Two sides, a link card and a video, with the choices a pasted address gets under them.
  admin("editor-pasted-link", "/admin/new", {
    open: async (p) => {
      await p.locator(".ed-ws .ProseMirror").click();
      await paste(p, LINKED_BLOCKS);
      await p.locator(".ed-ws .video").waitFor();
      await p.keyboard.press("Enter");
      await paste(p, "https://www.postgresql.org/docs/current/btree.html");
      await p.getByRole("listbox", { name: "Paste as" }).waitFor();
    },
  }),
  // The link box on a link that is there: what it could be shown as instead.
  admin("editor-link-box", "/admin/new", {
    open: async (p) => {
      await p.locator(".ed-ws .ProseMirror").click();
      await paste(p, "Read [the manual](https://www.postgresql.org/docs/current/btree.html) first.");
      await p.locator(".ed-ws .ProseMirror a").click();
      await p.keyboard.press("ControlOrMeta+k");
      await p.getByRole("group", { name: "Show it as" }).waitFor();
    },
  }),
  // An image with the caption field a selected one shows. It is a low one: over a tall block the bar follows the scroll on purpose.
  admin("editor-image-caption", "/admin/new", {
    open: async (p) => {
      await p.locator(".ed-ws .ProseMirror").click();
      await paste(p, "# A page\n\n![A page split](/icons/icon-192.png)\n\nAfter it.");
      await p.locator(".nv-img img").click();
      await p.locator(".nv-cap").waitFor();
    },
  }),
  // A formula in a sentence with its box open.
  admin("editor-formula", "/admin/new", {
    open: async (p) => {
      await p.locator(".ed-ws .ProseMirror").click();
      await paste(p, "A lookup in a tree of $n$ keys reads $\\log_{367} n$ pages.\n\nWith 367 keys to a page, three levels hold 49 million.");
      // Its last letter: the middle of a formula can be an empty box of KaTeX's, which a test may not press.
      await p.locator(".ed-ws .ed-tex .mathnormal").last().click();
      await p.locator(".ed-texbox .katex").waitFor();
    },
  }),
  admin("editor-table-menu", "/admin/new", {
    open: async (p) => {
      await p.locator(".ed-ws .ProseMirror").click();
      await paste(p, "| Page | Keys before | Keys after |\n|---|---:|---:|\n| Left | 367 | 184 |\n| Right | 0 | 184 |");
      await p.locator(".ed-ws .ProseMirror td").first().click();
      await p.locator(".ed-tblh.col").click();
      await p.getByRole("menu").waitFor();
    },
  }),
  // The same box under blocks written as lines: a Mermaid diagram with a message tapped, and a table with a cell changed.
  admin("editor-ask-mermaid", `/admin/edit/${MVCC.split("/").pop()}`, {
    mock: { "/api/admin/ai/availability": MODEL_READY },
    open: async (p) => {
      await p.locator(".fa-lines svg .node.fa-tap").first().click({ timeout: 30_000 });
      await p.locator(".it-sugs .sug").first().waitFor();
    },
  }),
  admin("editor-ask-matrix", `/admin/edit/${MVCC.split("/").pop()}`, {
    mock: {
      "/api/admin/ai/availability": MODEL_READY,
      "/api/admin/ai/compose": {
        markdown: linesAnswer(
          { words: "Say that tuple A was never deleted", edits: [{ do: "set", line: 4, text: "| A | 860 / 0 | Never deleted | yes | yes |" }] },
          { words: "Put the aborted deleter next to it", edits: [{ do: "order", lines: [4, 6, 5] }] },
        ),
        diagnostics: [],
        attempts: 1,
      },
    },
    open: async (p) => {
      await p.locator(".comm-matrix-wrap td").filter({ hasText: "never touched" }).click();
      await p.locator(".cw-ask").click();
      await p.locator(".fa-lines td.fa-tap").filter({ hasText: "never touched" }).click();
      await p.locator(".it-in input").fill("Say it in fewer words");
      await p.locator(".it-in button.go").click();
      await p.locator(".it-box .ticks").waitFor();
    },
  }),
  // Code with a line asked about and new lines proposed, and a picture kept as SVG with a shape tapped.
  admin("editor-ask-code", `/admin/edit/${MVCC.split("/").pop()}`, {
    explore: true,
    mock: {
      "/api/admin/ai/availability": MODEL_READY,
      "/api/admin/ai/compose": {
        markdown: linesAnswer(
          { words: "Say what the first line is for", edits: [{ do: "after", line: 1, text: "-- What the reader should look at first" }] },
          { words: "Close it with a note", edits: [{ do: "after", line: 2, text: "-- and what follows from it" }] },
        ),
        diagnostics: [],
        attempts: 1,
      },
    },
    open: async (p) => {
      await keepNoEdits(p);
      await p.locator(".cb-gutter span").first().click();
      await p.locator(".it-in input").fill("Explain it in comments");
      await p.locator(".it-in button.go").click();
      await p.locator(".it-box .ticks").waitFor();
    },
  }),
  admin("editor-ask-svg", "/admin/edit/tail-latency-and-why-averages-mislead", {
    mock: { "/api/admin/ai/availability": MODEL_READY },
    open: async (p) => {
      await p.locator(".fa-lines svg text[data-ask-n].fa-tap").first().click({ timeout: 30_000 });
      await p.locator(".it-sugs .sug").first().waitFor();
    },
  }),
  // Three pictures to choose from, reached from a line of code, and a photo beside the drawing read from it.
  admin("editor-three-pictures", `/admin/edit/${MVCC.split("/").pop()}`, {
    explore: true,
    mock: { "/api/admin/ai/availability": MODEL_READY, "/api/admin/ai/compose": { markdown: THREE_PICTURES, diagnostics: [], attempts: 1 } },
    open: async (p) => {
      await p.locator(".cb-gutter span").first().click();
      await p.locator(".it-sugs .sug", { hasText: "Draw what this does" }).click();
      await p.locator(".ag-shape").first().waitFor({ timeout: 30_000 });
      await p.locator(".ag-cardx .k-ai-acts").last().scrollIntoViewIfNeeded();
    },
  }),
  ...[["editor-photo-drawing", PHOTO_ANSWER, ""], ["editor-photo-two-drawings", PHOTO_OF_TWO, "How long four kinds of lock make a writer wait"]].map(([name, answer, words]) => admin(name, `/admin/edit/${MVCC.split("/").pop()}`, {
    explore: true,
    mock: { "/api/admin/ai/availability": { ...MODEL_READY, reads: { pictures: true, pdf: false } }, "/api/admin/ai/compose": { markdown: answer, diagnostics: [], attempts: 1 } },
    open: async (p) => {
      await p.locator(".ed-ws .ProseMirror > p").first().click();
      await p.keyboard.press("Enter");
      await p.keyboard.type("/whiteboard");
      await p.locator(".ed-slash, [role=listbox]").filter({ hasText: "From a photo or a sketch" }).first().waitFor();
      await p.keyboard.press("Enter");
      await p.locator(".ag-cardx input[type=file]").setInputFiles({ name: "board.png", mimeType: "image/png", buffer: DOT });
      await p.locator(".ag-say textarea").fill(words);
      await p.locator(".ag-cardx .k-ai-acts .go").click();
      await p.locator(".ag-drawn").first().waitFor({ timeout: 30_000 });
      await p.locator(".ag-cardx .k-ai-acts").last().scrollIntoViewIfNeeded();
    },
  })),
];
