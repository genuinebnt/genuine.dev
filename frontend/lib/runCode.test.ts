import { describe, expect, it } from "vitest";
import { describeFinish, isRunnableLanguage, splitRecords } from "./runCode";

describe("splitRecords", () => {
  it("keeps a record that arrives in two chunks until its newline shows up", () => {
    const first = splitRecords('{"event":"stdout","text":"he');
    expect(first.records).toEqual([]);
    const second = splitRecords(first.rest + 'llo"}\n{"event":"stderr","text":"x"}\n');
    expect(second.records).toEqual([
      { event: "stdout", text: "hello" },
      { event: "stderr", text: "x" },
    ]);
    expect(second.rest).toBe("");
  });

  it("skips a malformed line instead of ending the stream", () => {
    const { records } = splitRecords('not json\n{"event":"failed","message":"m"}\n');
    expect(records).toEqual([{ event: "failed", message: "m" }]);
  });
});

describe("describeFinish", () => {
  const base = { exit_code: 0, timed_out: false, output_truncated: false, duration_ms: 840 };

  it("reports success with the run time", () => {
    expect(describeFinish({ event: "finished", ...base })).toEqual({ ok: true, text: "✓ exited 0 · 0.8 s" });
  });

  it("names a timeout before an exit code, since a killed run has none", () => {
    expect(describeFinish({ event: "finished", ...base, exit_code: null, timed_out: true, duration_ms: 10000 }).text).toBe("✗ timed out after 10.0 s");
  });

  it("explains exit 137 as a likely out-of-memory kill", () => {
    expect(describeFinish({ event: "finished", ...base, exit_code: 137 }).text).toContain("out of memory");
  });
});

describe("isRunnableLanguage", () => {
  it("accepts the fence aliases the backend accepts and nothing else", () => {
    expect(["rs", "PY", "bash", "golang"].every(isRunnableLanguage)).toBe(true);
    expect(["sql", "", null, undefined].some(isRunnableLanguage)).toBe(false);
  });
});
