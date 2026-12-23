/**
 * A week of opened pages for the layout check: the check's own visits would change what Analytics → Speed shows. The numbers are made
 * up and the same on every run; the times count back from now, because the page reads them against today.
 */
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const ago = (ms) => new Date(Date.now() - ms).toISOString();

const parts = (connecting, network, server, database, code, drawing) => ({ connecting, network, server, database, code, drawing });
const NEXT = parts(0, 186, 21, 6, 34, 28);
const FIRST = parts(214, 402, 38, 9, 61, 96);
const times = (of, by) => Object.fromEntries(Object.entries(of).map(([part, ms]) => [part, ms * by]));
/** At p50, p90, p95 and p99. */
const atPercentiles = (of) => [1, 1.9, 2.6, 5.2].map((by) => times(of, by));
const totalOf = (of) => Object.values(of).reduce((sum, ms) => sum + ms, 0);

const row = (key, name, visits, by) => ({ key, name, visits, parts: atPercentiles(times(NEXT, by)), slow: totalOf(NEXT) * by * 2.6 });
const tile = (usual, previous) => ({ usual, previous, slow: usual * 2.4, spark: [1.1, 1, 1.3, null, 1.2, 0.9, 1].map((by) => by && usual * by) });

function report() {
  const days = Array.from({ length: 7 }, (_, day) => day);
  return {
    range: "7d",
    first_at: ago(40 * DAY),
    step: "day",
    steps: days.map((day) => ago((6 - day) * DAY)),
    opened: { everyone: 1_284, owner: 412, readers: 872 },
    felt: { fast: 912, fine: 291, slow: 81, held_up: [{ part: "network", visits: 268 }, { part: "server", visits: 61 }, { part: "drawing", visits: 43 }] },
    once_open: { press_ms: 48, frames_kept: 0.991, shift: 0.004 },
    where_it_goes: { first: atPercentiles(FIRST), next: atPercentiles(NEXT) },
    tiles: { network: tile(186, 231), server: tile(21, 20.8), database: tile(6.2, 4.1), drawing: tile(28, 36) },
    // The owner was away for a day, so one bar is empty.
    bars: days.map((day) => {
      if (day === 3) return { visits: 0, parts: [null, null, null, null], p50: null, p95: null, p99: null };
      const day_parts = times(NEXT, 0.8 + ((day * 3) % 5) / 5);
      const p50 = totalOf(day_parts);
      return { visits: 160 + day * 11, parts: atPercentiles(day_parts), p50, p95: p50 * 2.6, p99: p50 * 5.2 };
    }),
    rows: {
      page: [
        row("/admin/edit/*", "Editor", 96, 2.4),
        row("/admin/analytics/server", "Server", 58, 1.9),
        row("/writing/*", "An article", 641, 1),
        row("/", "Home", 260, 0.9),
        row("/topics/*", "A topic", 112, 0.8),
      ],
      country: [row("IN", "IN", 701, 1.2), row("US", "US", 214, 0.9), row("DE", "DE", 160, 0.3), row("BR", "BR", 48, 1.7), row("", "", 9, 1)],
      device: [row("phone", "Phone", 530, 1.3), row("computer", "Computer", 754, 0.9)],
    },
    trips: [{ country: "BR", ms: 214 }, { country: "IN", ms: 151 }, { country: "US", ms: 104 }, { country: "DE", ms: 14 }],
  };
}

const STEPS = [["connecting", 0, 214], ["page", 214, 75], ["server", 289, 21], ["database", 310, 6], ["downloading", 316, 77], ["files", 393, 164], ["code", 557, 61], ["asked", 618, 75], ["server", 693, 640], ["database", 1_333, 410], ["downloading", 1_743, 76], ["drawing", 1_819, 96]];
const LINES = [
  { path: "/writing/postgres-mvcc-dead-tuples-and-vacuum", page: "An article", country: "IN", phone: true, first: true, parts: parts(214, 467, 661, 416, 61, 96), trips: 3, felt: "slow", held_up_by: "server", usual_ms: 38, steps: STEPS },
  { path: "/admin/analytics/server", page: "Server", country: "IN", phone: false, first: false, parts: parts(0, 302, 44, 12, 36, 41), trips: 2, felt: "fine", held_up_by: "network", usual_ms: 186, steps: STEPS.slice(1, 6) },
  { path: "/", page: "Home", country: "US", phone: false, first: false, parts: parts(0, 104, 18, 4, 22, 24), trips: 1, felt: "fast", held_up_by: "network", usual_ms: 186, steps: STEPS.slice(1, 5) },
  { path: "/topics/distributed", page: "A topic", country: "", phone: true, first: false, parts: parts(0, 0, 0, 0, 12, 38), trips: 0, felt: "fast", held_up_by: "drawing", usual_ms: 28, steps: null },
];
/** Three days of the same four lines, so the headings between days are there too. */
const log = () => ({
  lines: Array.from({ length: 12 }, (_, at) => {
    const line = LINES[at % LINES.length];
    return { ...line, id: 1_000 - at, at: ago(Math.floor(at / LINES.length) * DAY + (at % LINES.length) * 20 * MINUTE), total: totalOf(line.parts) };
  }),
  more: true,
});

const card = (key, detector, headline, body, action) => ({ key, detector, severity: "warn", state: "new", headline, body, action, ask: null, subject: { kind: "site", id: key }, phrased: false, facts: [{ name: "one trip", value: 151, source: "opened pages of the last 7 days" }] });
const insights = () => ({
  insights: [
    card("distance", "speed_distance", "Distance is most of what you wait for", "When you go from page to page, 151 ms is the way to the server and back and 21 ms is the server.", { label: "See your visits", href: "/admin/analytics/speed?view=log&who=owner" }),
    card("row", "speed_in_a_row", "Editor waits for 4 requests in a row", "Each starts when the one before has answered, so a visit pays the distance 4 times. Asked together they would cost one trip.", { label: "See its visits", href: "/admin/analytics/speed?view=log&page=/admin/edit/*" }),
    card("now", "speed_server_now", "The database is slow since 14:20", "A page waits 410 ms for it, usually 6 ms. The last deploy was at about 14:15.", { label: "See today’s visits", href: "/admin/analytics/speed?view=log&range=24h&shown=not_fast" }),
  ],
  quiet: null,
});

export const SPEED_USE = {
  "/api/admin/analytics/speed?*": report,
  "/api/admin/analytics/speed/log?*": log,
  "/api/admin/insights?*surface=speed*": insights,
};
