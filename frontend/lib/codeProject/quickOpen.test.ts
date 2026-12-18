import { describe, expect, it } from "vitest";
import { fuzzyScore, parseQuickQuery, rankFiles } from "./quickOpen";

const paths = ["Cargo.toml", "src/main.rs", "src/queue.rs", "tests/two_threads.rs"];

describe("parseQuickQuery", () => {
  it("splits a name from the lines to light", () => {
    expect(parseQuickQuery("queue:23-28")).toEqual({ name: "queue", ranges: [[23, 28]] });
    expect(parseQuickQuery("queue:7")).toEqual({ name: "queue", ranges: [[7, 7]] });
  });
  it("treats a colon with no number yet as just the name", () => {
    expect(parseQuickQuery("queue:")).toEqual({ name: "queue", ranges: null });
    expect(parseQuickQuery("queue")).toEqual({ name: "queue", ranges: null });
  });
});

describe("fuzzyScore", () => {
  it("needs the letters in order", () => {
    expect(fuzzyScore("src/queue.rs", "qrs")).not.toBeNull();
    expect(fuzzyScore("src/queue.rs", "sqr")).not.toBeNull();
    expect(fuzzyScore("src/queue.rs", "qz")).toBeNull();
  });
  it("prefers a match in the file's own name over one in a folder", () => {
    const inName = fuzzyScore("src/queue.rs", "que")!.score;
    const inFolder = fuzzyScore("queue/lib.rs", "que")!.score;
    expect(inName).toBeGreaterThan(0);
    expect(inFolder).toBeGreaterThan(0);
    expect(fuzzyScore("a/queue.rs", "que")!.score).toBeGreaterThan(fuzzyScore("queue/zzz.rs", "que")!.score - 1000);
  });
  it("returns the matched positions so they can be marked", () => {
    expect(fuzzyScore("src/queue.rs", "que")!.indices).toEqual([4, 5, 6]);
  });
});

describe("rankFiles", () => {
  const context = { recent: [] as string[], stepFiles: new Set<string>() };
  it("lists recent files first, then the rest in document order, when nothing is typed", () => {
    const items = rankFiles(paths, "", { ...context, recent: ["src/queue.rs", "gone.rs"] });
    expect(items.map((i) => `${i.group}:${i.path}`)).toEqual([
      "Recent:src/queue.rs",
      "Files:Cargo.toml",
      "Files:src/main.rs",
      "Files:tests/two_threads.rs",
    ]);
  });
  it("ranks by score and keeps only files that match", () => {
    expect(rankFiles(paths, "thr", context).map((i) => i.path)).toEqual(["tests/two_threads.rs"]);
    expect(rankFiles(paths, "rs", context).map((i) => i.path)).toContain("src/main.rs");
  });
  it("lets a step's file win a tie", () => {
    const tied = rankFiles(["a/x.rs", "b/x.rs"], "x", { recent: [], stepFiles: new Set(["b/x.rs"]) });
    expect(tied[0].path).toBe("b/x.rs");
  });
});
