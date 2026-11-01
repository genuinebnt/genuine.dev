import { describe, expect, it } from "vitest";
import type { AdminItem } from "./admin/types";
import {
  UNASSIGNED,
  buildWikiTrees,
  dropBefore,
  flattenForSave,
  indentNode,
  moveNode,
  outdentNode,
  type WikiTreeNode,
} from "./adminWiki";

function row(overrides: Partial<AdminItem> = {}): AdminItem {
  return {
    slug: overrides.slug ?? "intro",
    title: overrides.title ?? "Intro",
    kind: overrides.kind ?? "wiki",
    status: overrides.status ?? "draft",
    published_at: null,
    scheduled_at: null,
    updated_at: "2026-11-01T00:00:00Z",
    reading_min: 1,
    series: null,
    metadata: {},
    ...overrides,
  };
}

function node(slug: string, children: WikiTreeNode[] = []): WikiTreeNode {
  return { slug, title: slug, status: "draft", children };
}

describe("buildWikiTrees", () => {
  it("nests chapters by parent, sorted by order", () => {
    const rows = [
      row({ slug: "root", metadata: { wiki: { book: "notes", parent: null, order: 1 } } }),
      row({ slug: "b", metadata: { wiki: { book: "notes", parent: "root", order: 2 } } }),
      row({ slug: "a", metadata: { wiki: { book: "notes", parent: "root", order: 1 } } }),
    ];
    const trees = buildWikiTrees(rows);
    const tree = trees.get("notes")!;
    expect(tree.map((n) => n.slug)).toEqual(["root"]);
    expect(tree[0].children.map((n) => n.slug)).toEqual(["a", "b"]);
  });

  it("surfaces a two-chapter parent cycle as extra roots instead of vanishing", () => {
    const rows = [
      row({ slug: "a", metadata: { wiki: { book: "notes", parent: "b", order: 1 } } }),
      row({ slug: "b", metadata: { wiki: { book: "notes", parent: "a", order: 1 } } }),
    ];
    const trees = buildWikiTrees(rows);
    const slugs = trees.get("notes")!.map((n) => n.slug).sort();
    expect(slugs).toEqual(["a", "b"]);
  });

  it("puts chapters without valid wiki metadata under UNASSIGNED", () => {
    const rows = [row({ slug: "standalone" })];
    const trees = buildWikiTrees(rows);
    expect(trees.get(UNASSIGNED)?.map((n) => n.slug)).toEqual(["standalone"]);
  });

  it("excludes non-wiki kinds entirely", () => {
    const rows = [row({ slug: "post", kind: "post" })];
    const trees = buildWikiTrees(rows);
    expect(trees.get(UNASSIGNED)).toEqual([]);
  });
});

describe("moveNode", () => {
  it("swaps a node with its next sibling", () => {
    const tree = [node("a"), node("b")];
    const after = moveNode(tree, "a", "down");
    expect(after.map((n) => n.slug)).toEqual(["b", "a"]);
  });

  it("is a no-op moving up from the top", () => {
    const tree = [node("a"), node("b")];
    const after = moveNode(tree, "a", "up");
    expect(after).toBe(tree);
  });

  it("is a no-op moving down from the bottom", () => {
    const tree = [node("a"), node("b")];
    const after = moveNode(tree, "b", "down");
    expect(after).toBe(tree);
  });

  it("moves within a nested sibling group", () => {
    const tree = [node("root", [node("x"), node("y")])];
    const after = moveNode(tree, "y", "up");
    expect(after[0].children.map((n) => n.slug)).toEqual(["y", "x"]);
  });
});

describe("indentNode", () => {
  it("becomes the last child of the previous sibling", () => {
    const tree = [node("a"), node("b")];
    const after = indentNode(tree, "b");
    expect(after.map((n) => n.slug)).toEqual(["a"]);
    expect(after[0].children.map((n) => n.slug)).toEqual(["b"]);
  });

  it("is a no-op with no previous sibling", () => {
    const tree = [node("a"), node("b")];
    const after = indentNode(tree, "a");
    expect(after).toBe(tree);
  });

  it("refuses to exceed MAX_DEPTH", () => {
    // "target" is already a depth-1 child; indenting it under "prev" (its
    // sibling) would push it to depth 2, past MAX_DEPTH.
    const tree = [node("root", [node("prev"), node("target")])];
    const after = indentNode(tree, "target");
    expect(after).toBe(tree);
  });
});

describe("dropBefore", () => {
  it("takes the target's place and depth, carrying its sub-chapters", () => {
    const tree = [node("a", [node("a1")]), node("b"), node("c")];
    const after = dropBefore(tree, "c", "a");
    expect(after.map((n) => n.slug)).toEqual(["c", "a", "b"]);
  });

  it("moves a top-level chapter in under another by dropping on a sub-chapter", () => {
    const tree = [node("a", [node("a1")]), node("b")];
    const after = dropBefore(tree, "b", "a1");
    expect(after.map((n) => n.slug)).toEqual(["a"]);
    expect(after[0].children.map((n) => n.slug)).toEqual(["b", "a1"]);
  });

  it("refuses to drop a chapter into its own subtree or past MAX_DEPTH", () => {
    const tree = [node("a", [node("a1")]), node("b", [node("b1")])];
    expect(dropBefore(tree, "a", "a1")).toBe(tree);
    expect(dropBefore(tree, "b", "a1")).toBe(tree);
  });
});

describe("outdentNode", () => {
  it("becomes the next sibling of its parent", () => {
    const tree = [node("root", [node("child")])];
    const after = outdentNode(tree, "child");
    expect(after.map((n) => n.slug)).toEqual(["root", "child"]);
  });

  it("is a no-op at the root", () => {
    const tree = [node("a"), node("b")];
    const after = outdentNode(tree, "a");
    expect(after).toBe(tree);
  });
});

describe("flattenForSave", () => {
  it("produces slug/parent/order for every node, order 1-based per sibling group", () => {
    const tree = [node("root", [node("a"), node("b")])];
    const flat = flattenForSave(tree);
    expect(flat).toEqual([
      { slug: "root", parent: null, order: 1 },
      { slug: "a", parent: "root", order: 1 },
      { slug: "b", parent: "root", order: 2 },
    ]);
  });
});
