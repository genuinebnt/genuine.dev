/**
 * The cases a block of code may not handle, tried on it in the sandbox (board `redesign/DrawingAndMedia.html` section 4): a model
 * names them, the server runs each one with the block as it is, and a change to the block is run on what broke before it is
 * shown. This holds one trial from the first ask to the last run, outside any view, so it goes on while the author writes
 * elsewhere.
 */
import { failureWords } from "../failureWords";
import { MAX_FIX_ROUNDS, TEST_PARALLELISM, runPool, type FixAttempt, type FixRound } from "./codeResults";

/** What the server needs to try a case; `null` stands for a case the sandbox cannot try, and `cannot` says why. */
export type Case = { name: string; input: string; trial?: unknown; cannot?: string };
export type Tried = { outcome: "returned" | "refused" | "broke" | "not_run"; says: string; setup_error?: string };
export type Subject = { language: string; code: string; elsewhere: string };

/** The fence languages cases can be tried in: the server puts its own line around the block, which the others have no room for. */
const LANGUAGES = new Set(["rust", "rs", "python", "py", "python3", "javascript", "js", "node", "mjs"]);
export const takesCases = (language: string) => LANGUAGES.has(language.toLowerCase());

/** The three requests a trial makes. */
export type CaseRequests = {
  cases: (subject: Subject, unbuilt: { case: Case; error: string }[]) => Promise<Case[]>;
  tryCase: (subject: Subject, one: Case) => Promise<Tried>;
  fix: (subject: Subject, broken: { case: Case; says: string }[], attempts: FixAttempt[]) => Promise<FixRound>;
};

export type Row = { case: Case; tried: Tried | "waiting" | "running" };

export type Fix = { step: "working"; round: number } | { step: "ready"; code: string } | { step: "failed"; why: string };

export type TrialState = {
  step: "finding" | "trying" | "tried" | "failed";
  rows: Row[];
  /** The code the results are about. */
  code: string;
  /** Whether that code is a change the author took. */
  isFixed: boolean;
  fix: Fix | null;
  /** Why no case could be named. */
  why: string | null;
};

const isTried = (row: Row): row is Row & { tried: Tried } => typeof row.tried === "object";
export const brokenRows = (rows: Row[]) => rows.filter(isTried).filter((row) => row.tried.outcome === "broke");
const triedRows = (rows: Row[]) => rows.filter(isTried).filter((row) => row.tried.outcome !== "not_run");

export class CaseTrial {
  private state: TrialState;
  private readonly listeners = new Set<() => void>();
  /** Which run is current: an answer to an earlier one is dropped. */
  private run = 0;

  constructor(
    private readonly subject: Subject,
    private readonly requests: CaseRequests,
  ) {
    this.state = { step: "finding", rows: [], code: subject.code, isFixed: false, fix: null, why: null };
  }

  readonly now = (): TrialState => this.state;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private set(change: Partial<TrialState>) {
    this.state = { ...this.state, ...change };
    this.listeners.forEach((listener) => listener());
  }

  /** The card is closed: whatever is still under way changes nothing any more. */
  readonly stop = () => {
    this.run += 1;
  };

  /** Names the cases and tries them, writing the ones that did not build once more. */
  readonly start = async () => {
    const run = (this.run += 1);
    this.set({ step: "finding", rows: [], fix: null, why: null });
    try {
      const cases = await this.requests.cases(this.about(), []);
      if (run !== this.run) return;
      this.set({ step: "trying", rows: cases.map((one) => ({ case: one, tried: "waiting" })) });
    } catch (error) {
      if (run === this.run) this.set({ step: "failed", why: failureWords(error, "The AI did not answer.") });
      return;
    }
    await this.tryRows(run, this.state.rows.keys());
    await this.rewriteUnbuilt(run);
    if (run === this.run) this.set({ step: "tried" });
  };

  /** Tries the same cases on `code`; no model is asked. */
  readonly again = async (code: string, isFixed = this.state.isFixed && code === this.state.code) => {
    const run = (this.run += 1);
    this.set({ step: "trying", code, isFixed, fix: null, rows: this.state.rows.map((row) => ({ ...row, tried: "waiting" })) });
    await this.tryRows(run, this.state.rows.keys());
    if (run === this.run) this.set({ step: "tried" });
  };

  /** Asks for a change that holds for what broke, up to three rounds, each one run first. */
  readonly findFix = async () => {
    const run = (this.run += 1);
    const broken = brokenRows(this.state.rows).map((row) => ({ case: row.case, says: row.tried.says }));
    const attempts: FixAttempt[] = [];
    for (let round = 1; round <= MAX_FIX_ROUNDS; round += 1) {
      this.set({ fix: { step: "working", round } });
      try {
        const answer = await this.requests.fix(this.about(), broken, [...attempts]);
        if (run !== this.run) return;
        if (answer.state !== "still_failing") return this.set({ fix: { step: "ready", code: answer.code } });
        attempts.push({ code: answer.code, error: answer.failure ?? "" });
      } catch (error) {
        if (run === this.run) this.set({ fix: { step: "failed", why: failureWords(error, "The AI did not answer.") } });
        return;
      }
    }
    this.set({ fix: { step: "failed", why: `${MAX_FIX_ROUNDS} changes were tried and none of them held. The last one still broke on ${attempts.at(-1)?.error.split("\n")[0] ?? "a case"}` } });
  };

  readonly dropFix = () => {
    this.run += 1;
    this.set({ fix: null });
  };

  private about(): Subject {
    return { ...this.subject, code: this.state.code };
  }

  private setRow(index: number, row: Partial<Row>) {
    this.set({ rows: this.state.rows.map((known, at) => (at === index ? { ...known, ...row } : known)) });
  }

  private async tryRows(run: number, indexes: Iterable<number>) {
    const isOver = () => run !== this.run;
    await runPool(
      [...indexes],
      TEST_PARALLELISM,
      async (index) => {
        this.setRow(index, { tried: "running" });
        const tried = await this.requests
          .tryCase(this.about(), this.state.rows[index].case)
          .catch((error): Tried => ({ outcome: "not_run", says: `Not run. ${failureWords(error, "The sandbox did not answer.")}` }));
        if (!isOver()) this.setRow(index, { tried });
      },
      isOver,
    );
  }

  /** A case that does not build is the model's mistake, not the author's: it gets one more go with what the compiler said. */
  private async rewriteUnbuilt(run: number) {
    if (run !== this.run) return;
    const unbuilt = [...this.state.rows.entries()].flatMap(([index, { case: one, tried }]) => (typeof tried === "object" && tried.setup_error !== undefined ? [{ index, case: one, error: tried.setup_error }] : []));
    if (unbuilt.length === 0) return;
    const said = new Map(unbuilt.map(({ index }) => [index, this.state.rows[index].tried]));
    unbuilt.forEach(({ index }) => this.setRow(index, { tried: "running" }));
    const rewritten = await this.requests.cases(this.about(), unbuilt.map(({ case: one, error }) => ({ case: one, error }))).catch(() => []);
    if (run !== this.run) return;
    const again = unbuilt.filter((_, at) => rewritten[at]);
    unbuilt.forEach(({ index, case: one }, at) => this.setRow(index, rewritten[at] ? { case: { ...rewritten[at], name: one.name } } : { tried: said.get(index) }));
    await this.tryRows(run, again.map(({ index }) => index));
  }
}

// ── In words ────────────────────────────────────────────────────────────────

const what = (code: string) => (/\b(fn|def|function)\b|=>/.test(code) ? "this function" : "this code");
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** The card's heading and the line under it. */
export function trialWords({ step, rows, code, isFixed, why }: TrialState): { head: string; line: string } {
  if (step === "failed") return { head: "No cases to try", line: `${why ?? ""} Nothing was changed.`.trim() };
  if (step === "finding") return { head: `Looking for what ${what(code)} may not handle`, line: "Then each case runs in the sandbox, with your code as it is." };
  const all = rows.length;
  if (step === "trying") return { head: `Trying ${all} ${plural(all, "case", "cases")}`, line: "Each one runs in the sandbox, with your code as it is." };
  if (triedRows(rows).length === 0) return { head: "None of these could be tried", line: "The sandbox could not run them, so nothing is known about your code." };
  const broken = brokenRows(rows).length;
  if (isFixed) return { head: broken === 0 ? "Nothing breaks any more" : `${broken} of ${all} ${plural(all, "case", "cases")} still ${plural(broken, "breaks", "break")} ${what(code)}`, line: "The same cases, run again after the change." };
  return { head: broken === 0 ? `Nothing here breaks ${what(code)}` : `${broken} of ${all} ${plural(all, "case", "cases")} ${plural(broken, "breaks", "break")} ${what(code)}`, line: "Every result below is what your code did, not a guess." };
}

export const fixLabel = (broken: number) => (broken === 1 ? "Fix the one that breaks" : `Fix the ${broken} that break`);

/** The rows of the table for the post: only what was seen to happen. */
export const tableRows = (rows: Row[]): [name: string, says: string][] => triedRows(rows).map((row) => [row.case.name, row.tried.says]);
