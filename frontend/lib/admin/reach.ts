import { authed } from "./client";
import type { Tier } from "./packs";

/** Wire shape of `GET /api/admin/agent/reach` (backend `infra/agent/admin_ops.rs`): how far the assistant's tools reach. */
export interface ReachRead {
  name: string;
  summary: string;
  /** Its answer can hold words a stranger chose. */
  outside_text: boolean;
}

export interface ReachWrite {
  method: string;
  path: string;
  tier: Tier;
}

export interface ReachLeftOut {
  method: string;
  path: string;
  reason: string;
}

export interface Reach {
  reads: ReachRead[];
  planned: ReachWrite[];
  excluded: ReachLeftOut[];
}

export type ReachTab = "reads" | "planned" | "excluded";

export const adminReach = async (): Promise<Reach> => (await authed("/api/admin/agent/reach")).json();

/** The widths, in percent, of the coverage bar's three parts; they add up to 100 whatever the counts. */
export function barShares(reach: Reach): [number, number, number] {
  const counts = [reach.reads.length, reach.planned.length, reach.excluded.length];
  const total = counts.reduce((sum, n) => sum + n, 0);
  if (total === 0) return [0, 0, 0];
  const first = Math.round((counts[0] / total) * 100);
  const second = Math.round((counts[1] / total) * 100);
  return [first, second, Math.max(0, 100 - first - second)];
}

/** One row of any tab, in the three columns the board draws: name, sentence, chip. */
export interface ReachRow {
  key: string;
  name: string;
  words: string;
  chip: string;
  chipColour: string;
}

const TIER_COLOUR: Record<Tier, string> = { T0: "var(--grn)", T1: "var(--vio)", T2: "var(--warn)", T3: "var(--bad)" };

/** The rows of `tab` that match `query` (words of the name, route or sentence, all of them, any case). */
export function rowsFor(reach: Reach, tab: ReachTab, query: string): ReachRow[] {
  const rows: ReachRow[] =
    tab === "reads"
      ? reach.reads.map((read) => ({
          key: read.name,
          name: read.name,
          words: read.summary,
          chip: read.outside_text ? "outside text" : "read",
          chipColour: read.outside_text ? "var(--warn)" : "var(--grn)",
        }))
      : tab === "planned"
        ? reach.planned.map((write) => ({
            key: `${write.method} ${write.path}`,
            name: `${write.method} ${write.path}`,
            words: "No tool yet.",
            chip: write.tier,
            chipColour: TIER_COLOUR[write.tier] ?? "var(--dim)",
          }))
        : reach.excluded.map((left) => ({
            key: `${left.method} ${left.path}`,
            name: `${left.method} ${left.path}`,
            words: left.reason,
            chip: "left out",
            chipColour: "var(--dim)",
          }));
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return rows;
  return rows.filter((row) => {
    const haystack = `${row.name} ${row.words}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
