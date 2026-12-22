import { describe, expect, it } from "vitest";
import { describeOutcome, diffLines, errorLine, reportDetail, reportTitle, runPool, runsToShow, summarise, type CodeOutcome } from "./codeResults";

const run = (over: Partial<CodeOutcome["runs"][number]> = {}) => ({ stdout: "", stderr: "", exit_code: 0, timed_out: false, output_truncated: false, duration_ms: 310, ...over });
const outcome = (over: Partial<CodeOutcome> = {}): CodeOutcome => ({ block: 0, language: "rust", expected: null, status: "passed", reason: null, runs: [run(), run()], mismatch: null, message: null, ...over });

describe("describeOutcome", () => {
  it("says a pass with its time and whether the post's output matched", () => {
    expect(describeOutcome(outcome())).toEqual({ dot: "", line: "passes · 0.31 s", chip: "pass" });
    expect(describeOutcome(outcome({ expected: "3" })).line).toBe("passes · 0.31 s · output matches");
  });

  it("names the line a Rust panic stopped at and the exit code", () => {
    const failed = outcome({ status: "failed", reason: "exit", runs: [run({ exit_code: 101, stderr: "thread 'main' panicked at src/main.rs:9:5:\nindex out of bounds", duration_ms: 400 })] });
    expect(describeOutcome(failed)).toEqual({ dot: "b", line: "panics at line 9 · exit 101 · 0.40 s", chip: null });
  });

  it("shows the first differing line when the output is not what the post says", () => {
    const mismatch = outcome({ status: "failed", reason: "mismatch", mismatch: { line: 2, expected: "5", actual: "4" } });
    expect(describeOutcome(mismatch).line).toBe("output differs at line 2: “4”, the post says “5”");
  });

  it("names the failing test of code that runs, and shows the tests' output rather than the clean run's", () => {
    const tests = run({ exit_code: 101, stdout: "running 2 tests\ntest adds ... ok\ntest wraps ... FAILED\n" });
    const failed = outcome({ status: "failed", reason: "tests", tests });
    expect(describeOutcome(failed).line).toBe("it runs, but the test “wraps” fails · 0.31 s");
    expect(runsToShow(failed)).toEqual([tests]);
    expect(describeOutcome(outcome({ tests: run() })).line).toBe("passes · 0.31 s · its tests pass");
  });

  it("calls two disagreeing runs flaky and a language the sandbox lacks skipped", () => {
    expect(describeOutcome(outcome({ status: "flaky" })).dot).toBe("w");
    expect(describeOutcome(outcome({ status: "skipped", runs: [] }))).toMatchObject({ dot: "i", chip: "skipped" });
  });
});

describe("errorLine", () => {
  it("reads a Python traceback's last frame line and error", () => {
    const trace = 'Traceback (most recent call last):\n  File "main.py", line 12, in <module>\n    boom()\nValueError: bad';
    expect(errorLine(trace)).toBe("ValueError: bad · line 12");
  });
  it("is null when nothing was written", () => expect(errorLine("  \n")).toBeNull());
});

describe("the report line", () => {
  it("counts passes among the blocks that ran, not the skipped", () => {
    const outcomes = [outcome(), outcome({ status: "failed" }), outcome({ status: "flaky" }), outcome({ status: "skipped", runs: [] })];
    const summary = summarise(outcomes);
    expect(reportTitle(summary)).toBe("Code: 1 of 3 blocks pass");
    expect(reportDetail(summary)).toBe("code · 1 fails · 1 flaky · 1 skipped");
  });
});

describe("runPool", () => {
  it("never has more than the limit in flight and does every item", async () => {
    let inFlight = 0;
    let peak = 0;
    const seen: number[] = [];
    await runPool([1, 2, 3, 4, 5], 2, async (item) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      seen.push(item);
      inFlight -= 1;
    });
    expect(peak).toBe(2);
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it("starts nothing more once told to stop", async () => {
    const seen: number[] = [];
    let stop = false;
    await runPool([1, 2, 3, 4], 1, async (item) => {
      seen.push(item);
      stop = true;
    }, () => stop);
    expect(seen).toEqual([1]);
  });
});

describe("diffLines", () => {
  it("shows a one-line fix as one removed and one added line", () => {
    expect(diffLines("a\nb\nc", "a\nB\nc")).toEqual([
      { op: "keep", text: "a" },
      { op: "del", text: "b" },
      { op: "ins", text: "B" },
      { op: "keep", text: "c" },
    ]);
  });
});
