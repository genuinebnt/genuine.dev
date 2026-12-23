import { DAY_MS } from "./dates";

/**
 * The last error the sandbox reported for a published page's code block, kept in this browser so the editor can offer
 * "Fix this error" with it (AGENT-PLAN §64.1 S4). The reader's Run button writes it; the editor reads it. A run that
 * succeeds clears it. A report is matched to a block by the page, the block's position among the runnable blocks, and the
 * block's first line, so an edited or reordered block never gets another block's error.
 */
const PREFIX = "runner-report:";
const KEEP_MS = DAY_MS;
const MAX_CHARS = 1500;

export type RunnerReport = { slug: string; block: number; head: string; error: string; at: number };

/** The first line with something on it: what tells one block from another. */
export function headOf(code: string): string {
  return (code.split("\n").find((line) => line.trim()) ?? "").trim().slice(0, 80);
}

const key = (slug: string, block: number) => `${PREFIX}${slug}:${block}`;

/** Remembers a failed run's error output (its tail, where compilers put the cause) or forgets the report after a good run. */
export function rememberRun(report: { slug: string; block: number; code: string; ok: boolean; stderr: string }, now = Date.now()): void {
  try {
    if (report.ok || !report.stderr.trim()) {
      localStorage.removeItem(key(report.slug, report.block));
      return;
    }
    const error = report.stderr.trim();
    const stored: RunnerReport = { slug: report.slug, block: report.block, head: headOf(report.code), error: error.length > MAX_CHARS ? error.slice(-MAX_CHARS) : error, at: now };
    localStorage.setItem(key(report.slug, report.block), JSON.stringify(stored));
  } catch {
    // Private mode: the editor simply has no report to offer.
  }
}

/** The report for this block, when there is a recent one and the block still starts the way it did. */
export function lastFailure(slug: string, block: number, code: string, now = Date.now()): RunnerReport | null {
  try {
    const raw = localStorage.getItem(key(slug, block));
    if (!raw) return null;
    const report = JSON.parse(raw) as RunnerReport;
    return now - report.at <= KEEP_MS && report.head === headOf(code) ? report : null;
  } catch {
    return null;
  }
}

const DIGEST_TAIL_LINES = 4;

/**
 * What "Fix this error" starts with: a short report whole, a long one as its first line (compilers lead with the
 * headline, `error[E0308]: mismatched types`) and the last lines, where the location and the hint are.
 */
export function errorDigest(error: string): string {
  const lines = error.trim().split("\n");
  return (lines.length <= DIGEST_TAIL_LINES + 2 ? lines : [lines[0], ...lines.slice(-DIGEST_TAIL_LINES)]).join("\n");
}
