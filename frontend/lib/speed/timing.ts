/** Times are milliseconds from one start. */
export type Span = { start: number; end: number };

/** What the API says of an answer in its `Server-Timing` header. `server` holds the database's share too. */
export type ServerTime = { server: number; database: number };

export const NOTHING_TOOK: ServerTime = { server: 0, database: 0 };

/** A reader's clock and the server's are not the same. */
const CLOCKS_DIFFER_MS = 5000;

/** Whether a page made at one time was already there when it was asked for at another (docs/EDGE-COPIES.md). */
export const wasKept = (made: number, asked: number): boolean => asked - made > CLOCKS_DIFFER_MS;

/** Reads the header as text, where no browser has parsed it. */
export function readServerTiming(header: string | null): ServerTime | null {
  const entries = (header ?? "").split(",").map((entry) => {
    const [name, ...parameters] = entry.split(";").map((part) => part.trim());
    const duration = parameters.find((parameter) => parameter.startsWith("dur="));
    return { name, duration: Number(duration?.slice(4)) };
  });
  return serverTime(entries);
}

/** The two numbers of ours; a proxy on the way adds entries of its own. */
export function serverTime(entries: readonly { name: string; duration: number }[]): ServerTime | null {
  const took = (name: string) => entries.find((entry) => entry.name === name && Number.isFinite(entry.duration))?.duration;
  const server = took("total");
  return server === undefined ? null : { server, database: Math.min(server, took("db") ?? 0) };
}

/** How much time the spans cover together. */
export function unionLength(spans: readonly Span[]): number {
  let covered = 0;
  let until = -Infinity;
  for (const { start, end } of [...spans].sort((a, b) => a.start - b.start)) {
    if (end <= until) continue;
    covered += end - Math.max(start, until);
    until = end;
  }
  return covered;
}

/** How much of `[start, end]` the spans cover. */
export function coveredWithin({ start, end }: Span, spans: readonly Span[]): number {
  return unionLength(spans.map((span) => ({ start: Math.max(start, span.start), end: Math.min(end, span.end) })).filter((span) => span.end > span.start));
}
