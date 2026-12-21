import { beforeEach, describe, expect, it } from "vitest";
import { lastFailure, rememberRun } from "./runnerReport";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
  });
});

const failed = { slug: "aba", block: 1, code: "\n  let head = 1;\nfn main() {}", ok: false, stderr: "error[E0382]: borrow of moved value\n  --> src/main.rs:3" };

describe("runner reports", () => {
  it("gives the editor the error of the block that failed", () => {
    rememberRun(failed, 1000);
    expect(lastFailure("aba", 1, "let head = 1;\nfn main() {}", 2000)?.error).toContain("E0382");
  });

  it("forgets the error once the block runs clean", () => {
    rememberRun(failed, 1000);
    rememberRun({ ...failed, ok: true, stderr: "" }, 1500);
    expect(lastFailure("aba", 1, failed.code, 2000)).toBeNull();
  });

  it("does not give a block the error of another one, or of its old text", () => {
    rememberRun(failed, 1000);
    expect(lastFailure("aba", 0, failed.code, 2000)).toBeNull();
    expect(lastFailure("aba", 1, "let head = 2;", 2000)).toBeNull();
  });

  it("lets an error go stale after a day", () => {
    rememberRun(failed, 1000);
    expect(lastFailure("aba", 1, failed.code, 1000 + 25 * 60 * 60 * 1000)).toBeNull();
  });

  it("keeps the tail of a very long error, where the cause is", () => {
    rememberRun({ ...failed, stderr: `${"noise\n".repeat(1000)}the real cause` }, 1000);
    const report = lastFailure("aba", 1, failed.code, 2000);
    expect(report?.error.length).toBeLessThanOrEqual(1500);
    expect(report?.error.endsWith("the real cause")).toBe(true);
  });
});
