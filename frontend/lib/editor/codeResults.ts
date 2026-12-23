import { plural } from "../plural";

/**
 * What testing a draft's code blocks found (`POST /admin/code/test`), in the words the Checks group, the line under a
 * block and the review report use. The server decides pass, fail and flaky (`app/code_check.rs`); this only words them.
 */

export type RunSummary = {
  stdout: string;
  stderr: string;
  exit_code: number | null;
  timed_out: boolean;
  output_truncated: boolean;
  duration_ms: number;
};

export type CodeStatus = "passed" | "failed" | "flaky" | "skipped" | "busy" | "unavailable";

export type CodeOutcome = {
  /** The block's number among the draft's runnable blocks. */
  block: number;
  language: string;
  /** What the post says the block prints, when it says. */
  expected: string | null;
  status: CodeStatus;
  reason: "exit" | "timeout" | "output_cap" | "mismatch" | "tests" | null;
  runs: RunSummary[];
  /** The run of the tests the code holds, when it holds any that Run does not start. */
  tests?: RunSummary | null;
  mismatch: { line: number; expected: string; actual: string } | null;
  message: string | null;
};

export type FixRound = {
  round: number;
  rounds_left: number;
  state: "passes" | "still_failing" | "already_passes";
  /** The block's code to show and, when it passes, to accept. */
  code: string;
  failure: string | null;
};

/** One earlier try of the fix loop, as the server wants it back. */
export type FixAttempt = { code: string; error: string };

export const MAX_FIX_ROUNDS = 3;

/** Blocks tested at once; the runner turns a further request away with "busy" and has few slots. */
export const TEST_PARALLELISM = 2;

const LANGUAGE_NAMES: Record<string, string> = {
  rust: "Rust", rs: "Rust", python: "Python", py: "Python", python3: "Python", javascript: "JavaScript", js: "JavaScript", node: "JavaScript", mjs: "JavaScript",
  go: "Go", golang: "Go", shell: "Shell", sh: "Shell", bash: "Shell",
};

export const languageName = (token: string): string => LANGUAGE_NAMES[token.toLowerCase()] ?? (token || "Text");

const seconds = (ms: number) => `${(ms / 1000).toFixed(ms < 1000 ? 2 : 1)} s`;

/** The most telling line of a program's error output: where it stopped, or its first line. */
export function errorLine(stderr: string): string | null {
  const text = stderr.trim();
  if (!text) return null;
  const panic = /panicked at [^\n:]*:(\d+)/.exec(text);
  if (panic) return `panics at line ${panic[1]}`;
  const lines = [...text.matchAll(/line (\d+)/g)];
  const last = lines[lines.length - 1];
  const head = (text.split("\n").filter(Boolean).pop() ?? "").slice(0, 80);
  if (last && /Traceback|File "/.test(text)) return `${head} · line ${last[1]}`;
  return (text.split("\n").find(Boolean) ?? "").slice(0, 80);
}

/** The first test the runner names as failing: Rust and Node say so on stdout, Python on stderr. */
export function failingTest(run: RunSummary): string | null {
  const said = `${run.stderr}\n${run.stdout}`;
  const named = /^test (\S+) \.\.\. FAILED$/m.exec(said) ?? /^FAIL: (\S+)/m.exec(said) ?? /^\s*✖ (.+?)(?: \([\d.]+m?s\))?$/m.exec(said);
  return named ? named[1].slice(0, 80) : null;
}

/** The run that explains a result: the tests when they are what failed, else the program. */
const tellingRun = (outcome: CodeOutcome): RunSummary | undefined => (outcome.status === "failed" && outcome.tests ? outcome.tests : outcome.runs[0]);

export type OutcomeLook = {
  /** The `ag-sv` colour class: "" green, "w" warm, "b" red, "i" grey. */
  dot: "" | "w" | "b" | "i";
  /** The line under the block's name. */
  line: string;
  /** The short word at the row's end when there is no button. */
  chip: string | null;
};

export function describeOutcome(outcome: CodeOutcome): OutcomeLook {
  const first = tellingRun(outcome);
  const took = first ? seconds(first.duration_ms) : "";
  switch (outcome.status) {
    case "passed":
      return { dot: "", line: `passes · ${took}${outcome.expected !== null ? " · output matches" : ""}${outcome.tests ? " · its tests pass" : ""}`, chip: "pass" };
    case "flaky":
      return { dot: "w", line: "differs between two runs · flaky", chip: null };
    case "skipped":
      return { dot: "i", line: `needs a language the sandbox does not run · skipped`, chip: "skipped" };
    case "busy":
      return { dot: "i", line: "the sandbox stayed busy · test again", chip: "busy" };
    case "unavailable":
      return { dot: "i", line: outcome.message ?? "the sandbox could not be reached", chip: "off" };
    case "failed":
      break;
  }
  switch (outcome.reason) {
    case "timeout":
      return { dot: "b", line: `ran out of time · ${took}`, chip: null };
    case "output_cap":
      return { dot: "b", line: `printed too much and was stopped · ${took}`, chip: null };
    case "tests": {
      const name = first && failingTest(first);
      return { dot: "b", line: name ? `it runs, but the test “${name}” fails · ${took}` : `it runs, but its tests fail · ${took}`, chip: null };
    }
    case "mismatch": {
      const m = outcome.mismatch;
      return { dot: "b", line: m ? `output differs at line ${m.line}: “${m.actual}”, the post says “${m.expected}”` : "output differs from the post", chip: null };
    }
    default:
      return { dot: "b", line: `${errorLine(first?.stderr ?? "") ?? "fails"} · exit ${first?.exit_code ?? "?"} · ${took}`, chip: null };
  }
}

/** The runs "Output" shows: both for a flaky block, otherwise the one that explains the result. */
export function runsToShow(outcome: CodeOutcome): RunSummary[] {
  if (outcome.status === "flaky") return outcome.runs;
  const telling = tellingRun(outcome);
  return telling ? [telling] : [];
}

/** What a failed block can be fixed from: the error text the model is shown again next round. */
export function failureOf(outcome: CodeOutcome): string {
  const first = tellingRun(outcome);
  if (outcome.status === "failed" && outcome.reason === "mismatch" && outcome.mismatch) {
    return `Output line ${outcome.mismatch.line} is “${outcome.mismatch.actual}” but the post says “${outcome.mismatch.expected}”.`;
  }
  return (first?.stderr.trim() || describeOutcome(outcome).line).slice(-2000);
}

/** Only a block that ran and did not pass can be fixed; a skipped, busy or unreachable one has nothing to fix. */
export const canFix = (outcome: CodeOutcome): boolean => outcome.status === "failed" || outcome.status === "flaky";

export type CodeSummary = { tested: number; passed: number; failed: number; flaky: number; skipped: number; waiting: number };

export function summarise(outcomes: CodeOutcome[]): CodeSummary {
  const count = (...statuses: CodeStatus[]) => outcomes.filter((o) => statuses.includes(o.status)).length;
  return { tested: outcomes.length, passed: count("passed"), failed: count("failed"), flaky: count("flaky"), skipped: count("skipped"), waiting: count("busy", "unavailable") };
}

/** The review report's line: how many of the blocks that ran passed, and what became of the rest. */
export function reportTitle(summary: CodeSummary): string {
  const ran = summary.tested - summary.skipped - summary.waiting;
  return `Code: ${summary.passed} of ${plural(ran, "block")} pass`;
}

export function reportDetail(summary: CodeSummary): string {
  return ["code", summary.failed && `${summary.failed} fail${summary.failed === 1 ? "s" : ""}`, summary.flaky && `${summary.flaky} flaky`, summary.skipped && `${summary.skipped} skipped`, summary.waiting && `${summary.waiting} not tested`]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Runs `work` over `items` with at most `limit` in flight, starting the next as one finishes; stops starting new ones when
 * `stopped()` says so. Results come back as each finishes through `done`.
 */
export async function runPool<T>(items: T[], limit: number, work: (item: T) => Promise<void>, stopped: () => boolean = () => false): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length && !stopped()) {
      const item = items[next];
      next += 1;
      await work(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export type LineChange = { op: "keep" | "del" | "ins"; text: string };

/** A line-by-line comparison of two versions of a block, for showing a fix as the lines that change. */
export function diffLines(before: string, after: string): LineChange[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const changes: LineChange[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      changes.push({ op: "keep", text: a[i] });
      i += 1;
      j += 1;
    } else if (i < a.length && (j === b.length || table[i + 1][j] >= table[i][j + 1])) {
      changes.push({ op: "del", text: a[i] });
      i += 1;
    } else {
      changes.push({ op: "ins", text: b[j] });
      j += 1;
    }
  }
  return changes;
}
