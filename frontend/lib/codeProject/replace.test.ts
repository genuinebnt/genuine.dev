import { describe, expect, it } from "vitest";
import { applyReplacements, previewReplacements, replacementProblem } from "./replace";
import { DEFAULT_SEARCH, searchProject } from "./search";

const files = [
  { path: "src/queue.rs", text: "struct Node<T> {\n    next: AtomicPtr<Node<T>>,\n}" },
  { path: "tests/two.rs", text: "// every Node is freed once\nlet node = 1;" },
];

describe("replace in the project", () => {
  it("replaces every hit on a line without moving the columns of the ones before", () => {
    const { hits } = searchProject(files, "Node", { ...DEFAULT_SEARCH, caseSensitive: true });
    const out = applyReplacements(files, previewReplacements(hits, "Node", { ...DEFAULT_SEARCH, caseSensitive: true }, "Cell"));
    expect(out[0].text).toBe("struct Cell<T> {\n    next: AtomicPtr<Cell<T>>,\n}");
    expect(out[1].text).toBe("// every Cell is freed once\nlet node = 1;");
  });

  it("replaces only the hits that are chosen and leaves other files out of the result", () => {
    const { hits } = searchProject(files, "Node", { ...DEFAULT_SEARCH, caseSensitive: true });
    const chosen = previewReplacements(hits, "Node", { ...DEFAULT_SEARCH, caseSensitive: true }, "Cell").filter((r) => r.hit.file === "src/queue.rs" && r.hit.line === 1);
    const out = applyReplacements(files, chosen);
    expect(out).toHaveLength(1);
    expect(out[0].text).toBe("struct Cell<T> {\n    next: AtomicPtr<Node<T>>,\n}");
  });

  it("expands capture groups in regular expression mode and keeps $ literal otherwise", () => {
    const options = { ...DEFAULT_SEARCH, regex: true };
    const { hits } = searchProject([{ path: "a.txt", text: "let a = 1;" }], "let (\\w+)", options);
    expect(previewReplacements(hits, "let (\\w+)", options, "const $1 /*$&*/")[0].with).toBe("const a /*let a*/");
    const plain = searchProject([{ path: "a.txt", text: "price" }], "price", DEFAULT_SEARCH);
    expect(previewReplacements(plain.hits, "price", DEFAULT_SEARCH, "$1")[0].with).toBe("$1");
  });

  it("matches whole words when asked and refuses a replacement with a line break", () => {
    const options = { ...DEFAULT_SEARCH, wholeWord: true, caseSensitive: true };
    const { hits } = searchProject([{ path: "a.rs", text: "node\nnodes\nsubnode" }], "node", options);
    expect(hits.map((h) => h.line)).toEqual([1]);
    expect(replacementProblem("a\nb")).not.toBeNull();
    expect(replacementProblem("ab")).toBeNull();
  });

  it("skips a hit whose line changed since the search", () => {
    const { hits } = searchProject(files, "Node", { ...DEFAULT_SEARCH, caseSensitive: true });
    const chosen = previewReplacements(hits, "Node", { ...DEFAULT_SEARCH, caseSensitive: true }, "Cell");
    const changed = [{ path: "src/queue.rs", text: "struct Other {\n    next: u8,\n}" }, files[1]];
    expect(applyReplacements(changed, chosen).find((f) => f.path === "src/queue.rs")?.text).toBe("struct Other {\n    next: u8,\n}");
  });
});
