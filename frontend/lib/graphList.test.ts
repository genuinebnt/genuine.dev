import { describe, expect, it } from "vitest";
import type { GraphEdge, GraphNode } from "./api";
import { graphListGroups, linksLabel, linksPerPage, listSummary, stepRow } from "./graphList";

const node = (slug: string, topic: string, extra: Partial<GraphNode> = {}): GraphNode => ({
  slug, title: slug, summary: null, kind: "post", href: `/writing/${slug}`, topic, tags: [], date: null, reading_min: 3, degree: 0, rank: 0, ...extra,
});

describe("linksPerPage", () => {
  const edges: GraphEdge[] = [
    { from: "a", to: "b", kind: "link" },
    { from: "a", to: "c", kind: "tag" },
    { from: "b", to: "a", kind: "link" },
  ];

  it("counts every link that touches a page, in either direction", () => {
    expect(linksPerPage(edges, new Set(["link", "tag"]))).toEqual(new Map([["a", 3], ["b", 2], ["c", 1]]));
  });

  it("ignores the kinds the reader switched off, as the canvas does", () => {
    expect(linksPerPage(edges, new Set(["link"])).get("c")).toBeUndefined();
    expect(linksPerPage(edges, new Set(["link"])).get("a")).toBe(2);
  });
});

describe("graphListGroups", () => {
  const nodes = [node("hazard", "rust"), node("epochs", "rust"), node("btree", "databases"), node("misc", ""), node("lsm", "databases"), node("arc", "rust")];
  const links = new Map([["hazard", 7], ["epochs", 9], ["btree", 5], ["arc", 9]]);
  const all = () => true;

  it("puts the biggest topic first and untagged last", () => {
    expect(graphListGroups(nodes, all, links, "links").map((g) => g.topic)).toEqual(["rust", "databases", "untagged"]);
  });

  it("sorts rows by links, then by title", () => {
    const rust = graphListGroups(nodes, all, links, "links")[0];
    expect(rust.rows.map((r) => [r.node.slug, r.links])).toEqual([["arc", 9], ["epochs", 9], ["hazard", 7]]);
  });

  it("sorts newest first with undated pages last", () => {
    const dated = [node("old", "rust", { date: "2025-01-01" }), node("none", "rust"), node("new", "rust", { date: "2026-06-01" })];
    expect(graphListGroups(dated, all, links, "newest")[0].rows.map((r) => r.node.slug)).toEqual(["new", "old", "none"]);
  });

  it("drops what the filters hide and a topic left with nothing", () => {
    const groups = graphListGroups(nodes, (n) => n.topic !== "databases", links, "title");
    expect(groups.map((g) => g.topic)).toEqual(["rust", "untagged"]);
    expect(groups[0].rows.map((r) => r.node.slug)).toEqual(["arc", "epochs", "hazard"]);
  });
});

describe("listSummary", () => {
  it("says what a screen reader needs after a filter changes", () => {
    const groups = graphListGroups([node("a", "rust"), node("b", "rust"), node("c", "go")], () => true, new Map(), "links");
    expect(listSummary(groups, "links")).toBe("3 pages in 2 topics, sorted by links");
    expect(listSummary([], "title")).toBe("No pages match these filters");
  });
});

describe("rows", () => {
  it("labels one link in the singular", () => {
    expect(linksLabel(1)).toBe("1 link");
    expect(linksLabel(9)).toBe("9 links");
  });

  it("moves with the arrows and stops at either end", () => {
    expect(stepRow(0, "ArrowUp", 4)).toBe(0);
    expect(stepRow(3, "ArrowDown", 4)).toBe(3);
    expect(stepRow(1, "ArrowDown", 4)).toBe(2);
    expect(stepRow(2, "Home", 4)).toBe(0);
    expect(stepRow(0, "End", 4)).toBe(3);
  });
});
