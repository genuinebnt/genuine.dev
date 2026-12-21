/**
 * The reference list's health (AGENT-PLAN §65.1, R4): addresses that no longer answer, the same source listed
 * twice under two spellings of its address, and a kind that does not fit the address. The checks are deterministic;
 * the server only says which addresses are dead and what the Wayback Machine has for them.
 */
import { canonicalAddress, guessKind } from "./referenceDetect";
import { isWebAddress, KIND_LABEL, type ReferenceDraft, type ReferenceKind } from "./references";

/** The server's answer for one address (`POST /api/admin/references/health`). */
export interface HealthAnswer {
  url: string;
  state: "fine" | "broken" | "timeout" | "refused" | "skipped" | "unreachable" | "unclear" | "pending";
  status: number | null;
  archive: { url: string; taken: string } | null;
}

export type HealthItem =
  | { kind: "dead"; id: string; rowKey: string; number: number; address: string; status: number | null; archive: { url: string; year: number } | null; paragraph: number | null }
  | { kind: "duplicate"; id: string; rowKeys: string[]; numbers: number[]; title: string }
  | { kind: "kind"; id: string; rowKey: string; number: number; title: string; listedAs: ReferenceKind; looksLike: ReferenceKind };

/** `aturon.github.io/blog/…`: the host and the start of the path, as the card names an address. */
export function shortAddress(address: string): string {
  try {
    const url = new URL(address);
    const path = url.pathname.replace(/\/$/, "");
    const host = url.hostname.replace(/^www\./, "");
    if (!path) return host;
    return path.length > 12 ? `${host}${path.slice(0, 12)}…` : `${host}${path}`;
  } catch {
    return address;
  }
}

/**
 * What the card lists, in the order a person would fix it: dead addresses, then sources listed twice, then
 * kinds that look wrong. `paragraphOf` is the ¶ a row is tied to, when it is tied.
 */
export function healthItems(rows: ReferenceDraft[], answers: HealthAnswer[], paragraphOf: (row: ReferenceDraft) => number | null): HealthItem[] {
  const byAddress = new Map(answers.map((answer) => [answer.url, answer]));
  const items: HealthItem[] = [];

  rows.forEach((row, index) => {
    const answer = byAddress.get(row.url.trim());
    if (answer?.state !== "broken") return;
    items.push({
      kind: "dead",
      id: `dead-${row.key}`,
      rowKey: row.key,
      number: index + 1,
      address: shortAddress(row.url),
      status: answer.status,
      archive: answer.archive ? { url: answer.archive.url, year: new Date(answer.archive.taken).getUTCFullYear() } : null,
      paragraph: paragraphOf(row),
    });
  });

  const groups = new Map<string, number[]>();
  rows.forEach((row, index) => {
    if (!isWebAddress(row.url.trim())) return;
    const key = canonicalAddress(row.url.trim());
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  for (const [key, indexes] of groups) {
    if (indexes.length < 2) continue;
    items.push({ kind: "duplicate", id: `dup-${key}`, rowKeys: indexes.map((index) => rows[index].key), numbers: indexes.map((index) => index + 1), title: rows[indexes[0]].title.trim() || shortAddress(rows[indexes[0]].url) });
  }

  rows.forEach((row, index) => {
    if (!isWebAddress(row.url.trim())) return;
    const guessed = guessKind(row.url.trim());
    // Only the guesses that are certain from the address count: a scholarly host or a video site. "Article" is the
    // fallback of the guess, and a blog host (github.io, medium.com) also serves papers and plain pages.
    if ((guessed !== "paper" && guessed !== "video") || guessed === row.kind) return;
    items.push({ kind: "kind", id: `kind-${row.key}`, rowKey: row.key, number: index + 1, title: row.title.trim() || shortAddress(row.url), listedAs: row.kind, looksLike: guessed });
  });

  return items;
}

/** The web addresses worth asking the server about: each once, in the order listed. */
export function addressesToCheck(rows: ReferenceDraft[]): string[] {
  const seen = new Set<string>();
  for (const row of rows) {
    const address = row.url.trim();
    if (isWebAddress(address)) seen.add(address);
  }
  return [...seen];
}

/** Merges the listed rows into the first of them: the others' fields fill what the first leaves empty, and a tie is kept. */
export function mergeRows(rows: ReferenceDraft[], rowKeys: string[]): ReferenceDraft[] {
  const [keep, ...others] = rows.filter((row) => rowKeys.includes(row.key));
  if (!keep) return rows;
  const merged: ReferenceDraft = {
    ...keep,
    title: keep.title.trim() || others.find((row) => row.title.trim())?.title || "",
    author: keep.author.trim() || others.find((row) => row.author.trim())?.author || "",
    note: keep.note.trim() || others.find((row) => row.note.trim())?.note || "",
    cite: keep.cite ?? others.find((row) => row.cite)?.cite ?? null,
  };
  const dropped = new Set(others.map((row) => row.key));
  return rows.filter((row) => !dropped.has(row.key)).map((row) => (row.key === keep.key ? merged : row));
}

/** The one-line reason a card row gives for a kind correction. */
export function kindLine(item: Extract<HealthItem, { kind: "kind" }>): string {
  return `Listed as ${KIND_LABEL[item.listedAs]}; the address looks like a ${KIND_LABEL[item.looksLike].toLowerCase()}`;
}
