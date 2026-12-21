import { describe, expect, it } from "vitest";
import { DEFAULT_SEARCH, globMatches, groupByFile, MAX_HITS, searchProject } from "./search";

const files = [
  { path: "src/queue.rs", text: "struct Node<T> {\n    next: AtomicPtr<Node<T>>,\n}\nlet node = Node::boxed(None);" },
  { path: "tests/t.rs", text: "// every Node is freed\nfn nodes() {}" },
];

describe("searchProject", () => {
  it("finds every match with its line and columns, in file order", () => {
    const { hits, fileCount } = searchProject(files, "Node", DEFAULT_SEARCH);
    expect(fileCount).toBe(2);
    expect(hits.map((h) => `${h.file}:${h.line}:${h.start}`)).toEqual([
      "src/queue.rs:1:7",
      "src/queue.rs:2:20",
      "src/queue.rs:4:4",
      "src/queue.rs:4:11",
      "tests/t.rs:1:9",
      "tests/t.rs:2:3",
    ]);
  });

  it("is case-insensitive unless asked", () => {
    expect(searchProject(files, "node", DEFAULT_SEARCH).hits.length).toBeGreaterThan(
      searchProject(files, "node", { ...DEFAULT_SEARCH, caseSensitive: true }).hits.length,
    );
  });

  it("matches whole words only on request", () => {
    const loose = searchProject(files, "node", DEFAULT_SEARCH).hits.filter((h) => h.file === "tests/t.rs").length;
    const whole = searchProject(files, "node", { ...DEFAULT_SEARCH, wholeWord: true }).hits.filter((h) => h.file === "tests/t.rs").length;
    expect(loose).toBe(2); // "Node" and "nodes"
    expect(whole).toBe(1); // only "Node"
  });

  it("treats the query as plain text unless it is a regular expression", () => {
    const text = [{ path: "a", text: "a.b a+b axb" }];
    expect(searchProject(text, "a.b", DEFAULT_SEARCH).hits).toHaveLength(1);
    expect(searchProject(text, "a.b", { ...DEFAULT_SEARCH, regex: true }).hits).toHaveLength(3);
  });

  it("reports a regular expression that does not parse instead of throwing", () => {
    const result = searchProject(files, "(", { ...DEFAULT_SEARCH, regex: true });
    expect(result.error).toMatch(/./);
    // The reader gets the reason, not the engine's echo of the pattern and flags.
    expect(result.error).not.toMatch(/\/gi/);
    expect(result.hits).toEqual([]);
  });

  it("does not loop on an expression that matches nothing but the empty string", () => {
    expect(searchProject(files, "x*", { ...DEFAULT_SEARCH, regex: true }).hits.every((h) => h.end > h.start)).toBe(true);
  });

  it("stops at the cap and says so", () => {
    const text = [{ path: "big", text: Array.from({ length: MAX_HITS + 50 }, () => "needle").join("\n") }];
    const result = searchProject(text, "needle", DEFAULT_SEARCH);
    expect(result.hits).toHaveLength(MAX_HITS);
    expect(result.truncated).toBe(true);
  });

  it("returns nothing for an empty query", () => {
    expect(searchProject(files, "", DEFAULT_SEARCH).hits).toEqual([]);
  });

  it("groups hits by file", () => {
    const groups = groupByFile(searchProject(files, "Node", DEFAULT_SEARCH).hits);
    expect(groups.map((g) => [g.file, g.hits.length])).toEqual([["src/queue.rs", 4], ["tests/t.rs", 2]]);
  });
});

describe("path filter", () => {
  it("matches folders, extensions and names the way people write them", () => {
    expect(globMatches("src/**", "src/io/reader.rs")).toBe(true);
    expect(globMatches("src/**", "tests/t.rs")).toBe(false);
    expect(globMatches("*.rs", "src/io/reader.rs")).toBe(true);
    expect(globMatches("src/*.rs", "src/io/reader.rs")).toBe(false);
    expect(globMatches("src", "src/main.rs")).toBe(true);
    expect(globMatches("Cargo.toml", "Cargo.toml")).toBe(true);
    expect(globMatches("*.py, *.go", "a/b.go")).toBe(true);
    expect(globMatches("", "anything")).toBe(true);
  });

  it("limits a search to the files that match", () => {
    const hits = searchProject(files, "Node", { ...DEFAULT_SEARCH, glob: "tests/**" }).hits;
    expect(hits.map((h) => h.file)).toEqual(["tests/t.rs", "tests/t.rs"]);
  });
});
