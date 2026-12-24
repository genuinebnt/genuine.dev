/**
 * A month of AI use for the layout check: a seeded site has no model, so Analytics → AI would only show that. The numbers are made up
 * and the same on every run; the times count back from now, because the page reads them against today.
 */
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms) => new Date(Date.now() - ms).toISOString();

const MODEL = "gemini-3.1-flash-lite";
const VECTORS = "gemini-embedding-001";
const FEATURES = [
  { group: "assistant", name: "Assistant", who: "owner", model: MODEL, requests: 31, each: 22_000, wait_ms: 4_200 },
  { group: "search", name: "Search by meaning", who: "itself", model: VECTORS, requests: 33, each: 2_900, wait_ms: 400 },
  { group: "editor", name: "Editor help", who: "owner", model: MODEL, requests: 11, each: 2_610, wait_ms: 2_600 },
  { group: "readers", name: "Readers’ questions", who: "reader", model: MODEL, requests: 6, each: 3_260, wait_ms: 3_100 },
  { group: "glossary", name: "Glossary drafts", who: "itself", model: MODEL, requests: 3, each: 5_340, wait_ms: 6_300 },
  { group: "wording", name: "Insight wording", who: "itself", model: MODEL, requests: 3, each: 960, wait_ms: 1_900 },
];
const DAYS = 30;
/** Quiet days and busy ones, with today the busiest. */
const busy = (step) => (step === DAYS - 1 ? 3 : 1 + ((step * 7) % 5) / 5);

function report() {
  const cells = Array.from({ length: DAYS }, (_, step) =>
    FEATURES.map(({ group, who, model, requests, each }) => {
      const count = Math.round(requests * busy(step));
      return { step, group, model, who, requests: count, failed: Math.round(count / 30), sent: count * each, back: count * 40, cost_micros: Math.round(count * each * 0.1 + count * 16) };
    }),
  ).flat();
  const sum = (rows, key) => rows.reduce((all, row) => all + row[key], 0);
  const spark = (key) => Array.from({ length: DAYS }, (_, step) => sum(cells.filter((cell) => cell.step === step), key));
  const rowsBy = (side, nameOf) =>
    [...new Set(cells.map((cell) => cell[side]))].map((key) => {
      const own = cells.filter((cell) => cell[side] === key);
      return { key, name: nameOf(key), requests: sum(own, "requests"), failed: sum(own, "failed"), tokens: sum(own, "sent") + sum(own, "back"), cost_micros: sum(own, "cost_micros"), wait_ms: FEATURES.find((feature) => Object.values(feature).includes(key)).wait_ms };
    });
  const job = (key, group, times) => {
    const own = cells.filter((cell) => cell.group === group);
    return { key, on: true, requests: sum(own, "requests"), tokens: sum(own, "sent"), useful: { times, of: sum(own, "requests") } };
  };
  const started = (who) => sum(cells.filter((cell) => cell.who === who), "requests");
  return {
    range: "30d",
    connected: true,
    first_at: ago(80 * DAY),
    step: "day",
    steps: Array.from({ length: DAYS }, (_, step) => ago((DAYS - 1 - step) * DAY)),
    started: { owner: started("owner"), reader: started("reader"), itself: started("itself") },
    requests: { value: sum(cells, "requests"), previous: 1_230, spark: spark("requests") },
    tokens: { sent: sum(cells, "sent"), back: sum(cells, "back"), previous: 14_000_000, spark: spark("sent") },
    wait: { usual_ms: 2_600, slow_ms: 7_500, spark: spark("requests").map((count) => 2_000 + count) },
    failed: { value: sum(cells, "failed"), previous: 42, spark: spark("failed") },
    cells,
    rows: { feature: rowsBy("group", (key) => FEATURES.find(({ group }) => group === key).name), model: rowsBy("model", (key) => key), who: rowsBy("who", (key) => ({ owner: "You", reader: "Readers", itself: "By itself" })[key]) },
    failures: [
      { outcome: "rate_limited", requests: 52 },
      { outcome: "no_answer", requests: 16 },
      { outcome: "day_used_up", requests: 11 },
      { outcome: "cut_off", requests: 8 },
    ],
    jobs: [job("search", "search", 130), job("glossary", "glossary", 5), job("wording", "wording", 52)],
    glossary_weekly: false,
    held_until: null,
    key: {
      provider: "gemini",
      model: MODEL,
      free: true,
      today: { used: 298, limit: 500 },
      minute: { used: 3, limit: 15 },
      minute_tokens: { used: 33_000, limit: 250_000 },
      used_up: false,
      day_ends: ago(-9 * HOUR),
      others: [{ name: "Search by meaning", model: VECTORS, used: 130, limit: 1_000 }],
    },
    paid: { list_usd: 2.65, month_usd: 2.1, cap_cents: 1_000 },
  };
}

const LINE = { slug: null, title: null, conversation: null, started_by: "owner", models: [MODEL], requests: 1, failed: 0, sent: 2_400, back: 300, took_ms: 2_600, repeats: false, slow: false, outcome: "ok", texts: 0, texts_of: 0, held: null, steps: null };
const step = (asked_for, took_ms, outcome = "ok") => ({ group: "assistant", outcome, took_ms, tokens: 23_000, asked_for });
const LINES = [
  {
    group: "assistant", name: "Assistant", label: "Answer in a conversation", conversation: "00000000-0000-4000-8000-000000000001", requests: 4, failed: 1, sent: 96_000, back: 1_900, took_ms: 41_000, slow: true,
    held: { tools: 61_000, instructions: 21_000, earlier: 30_000, read: 14_000, question: 400 },
    steps: [step(["docs.search", "docs.get"], 3_800), step(["docs.get"], 21_000, "rate_limited"), step(["docs.propose_edit"], 9_300), step(null, 6_900)],
  },
  { group: "search", name: "Search by meaning", label: "Saved", slug: "postgres-mvcc-dead-tuples-and-vacuum", title: "PostgreSQL MVCC: how dead tuples accumulate and when autovacuum gives up", started_by: "itself", models: [VECTORS], requests: 14, sent: 41_000, back: 0, took_ms: 400, repeats: true, texts: 3, texts_of: 14 },
  { group: "editor", name: "Editor help", label: "Rewrite", slug: "postgres-mvcc-dead-tuples-and-vacuum", title: "PostgreSQL MVCC: how dead tuples accumulate and when autovacuum gives up", outcome: "cut_off" },
  { group: "readers", name: "Readers’ questions", label: "Question from a reader", slug: "postgres-mvcc-dead-tuples-and-vacuum", title: "PostgreSQL MVCC: how dead tuples accumulate and when autovacuum gives up", started_by: "reader" },
  { group: "glossary", name: "Glossary drafts", label: "Looked for glossary terms", started_by: "itself", outcome: "rate_limited", failed: 1, sent: 0, back: 0 },
  { group: "assistant", name: "Assistant", label: "Answer in a conversation", outcome: "day_used_up", failed: 1, sent: 0, back: 0 },
];
/** Three days of the same six lines, so the headings between days are there too. */
const log = () => ({
  lines: Array.from({ length: 18 }, (_, at) => {
    const when = ago(Math.floor(at / 6) * DAY + (at % 6) * 20 * 60_000);
    return { ...LINE, ...LINES[at % 6], id: 1_000 - at, at: when, until: LINES[at % 6].repeats ? new Date(Date.parse(when) + 40 * 60_000).toISOString() : when };
  }),
  more: true,
});

const card = (key, detector, headline, body, action) => ({ key, detector, severity: "warn", state: "new", headline, body, action, ask: null, subject: { kind: "site", id: key }, phrased: false, facts: [{ name: "requests used today", value: 298, source: "this site’s requests since 08:00" }] });
const insights = () => ({
  insights: [
    card("day", "ai_day_runs_out", "Today’s requests run out around 13:10", "298 of 500 are used and about 97 go out every hour. Without background work they last until about 13:40.", { label: "Hold background work until 08:00", href: "/admin/analytics/ai#jobs" }),
    card("same", "ai_same_text", "One post was sent 214 times on Mon 21 Dec", "“PostgreSQL MVCC: how dead tuples accumulate” had changed 23 times. The other 191 requests sent the same words again.", { label: "See the 214 requests", href: "/admin/analytics/ai?view=log&features=search&day=2026-12-21" }),
    card("idle", "ai_idle_job", "Glossary drafts mostly find nothing new", "Of the last 99 pages it read, 5 had a term to suggest. Once a week, it reads a page you keep editing once.", { label: "Run it once a week", href: "/admin/analytics/ai#jobs" }),
  ],
  quiet: null,
});

const outcomes = { days: 30, kinds: [{ kind: "Shorten", accepted: 18, rejected: 6 }, { kind: "Write a block", accepted: 7, rejected: 2 }, { kind: "Suggest", accepted: 2, rejected: 11 }], agents: [] };

export const AI_USE = {
  "/api/admin/ai/report?*": report,
  "/api/admin/ai/log?*": log,
  "/api/admin/insights?*surface=ai*": insights,
  "/api/admin/ai/outcomes*": outcomes,
};
