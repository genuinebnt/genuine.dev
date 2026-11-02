import { describe, expect, it } from "vitest";
import type { CorpusGraph, GraphNode } from "./api";
import {
  adjacencyOf,
  linkCounts,
  alikeBySurroundings,
  alikeByTags,
  looksOff,
  neighbourhood,
  titleFromSlug,
  nodeShape,
  seriesMembersOf,
  startCandidates,
} from "./graphView";

const node = (slug: string, extra: Partial<GraphNode> = {}): GraphNode => ({
  slug,
  title: slug,
  summary: null,
  kind: "post",
  href: `/writing/${slug}`,
  topic: "rust",
  tags: [],
  date: null,
  reading_min: 5,
  degree: 1,
  rank: 0.1,
  ...extra,
});

const graph: CorpusGraph = {
  nodes: [node("a", { rank: 0.5 }), node("b"), node("c"), node("d", { degree: 0 }), node("w", { kind: "wiki" })],
  edges: [
    { from: "a", to: "b", kind: "link" },
    { from: "b", to: "c", kind: "series" },
    { from: "a", to: "c", kind: "tag" },
  ],
  stats: { components: 2, loops: 0 },
  missing: [{ target: "hazard-pointers", linked_from: ["a"] }],
};

describe("node facts", () => {
  it("counts authored links by direction only", () => {
    expect(linkCounts(graph.edges, "b")).toEqual({ into: 1, out: 0 });
    expect(linkCounts(graph.edges, "c")).toEqual({ into: 0, out: 0 });
  });

  it("draws wiki pages as squares and series parts as diamonds", () => {
    const members = seriesMembersOf(graph.edges);
    expect(nodeShape(node("w", { kind: "wiki" }), members)).toBe("square");
    expect(nodeShape(node("b"), members)).toBe("diamond");
    expect(nodeShape(node("a"), members)).toBe("circle");
  });

  it("starts from the highest-ranked pages", () => {
    expect(startCandidates(graph.nodes, 1)[0].slug).toBe("a");
  });
});

describe("alike", () => {
  const tagged = [node("a", { tags: ["async", "rust"] }), node("b", { tags: ["async"] }), node("c", { tags: ["sql"] }), node("d", { tags: ["rust", "async"] })];

  it("ranks pages by the tags they share and drops pages sharing none", () => {
    const found = alikeByTags(tagged[0], tagged);
    expect(found.map((x) => x.node.slug)).toEqual(["d", "b"]);
    expect(found[0].score).toBe(1);
  });

  it("ranks pages by how much of their neighbourhood they share, never pages with no overlap", () => {
    const found = alikeBySurroundings(graph.nodes[0], graph.nodes, adjacencyOf(graph));
    expect(found.map((x) => x.node.slug)).toEqual(["b", "c"]);
  });
});

describe("neighbourhood", () => {
  it("reaches pages out to the given number of hops", () => {
    const adjacency = adjacencyOf(graph);
    expect([...neighbourhood(adjacency, "a", 1)].sort()).toEqual(["a", "b", "c"]);
    expect([...neighbourhood(adjacency, "d", 3)]).toEqual(["d"]);
  });
});

describe("looksOff", () => {
  it("lists missing link targets before lonely pages", () => {
    const odd = looksOff(graph);
    expect(odd[0]).toMatchObject({ label: "Hazard pointers", why: "linked, no page", href: null });
    expect(odd[1]).toMatchObject({ slug: "d", why: "no links" });
  });

  it("humanises a slug that has no page title", () => {
    expect(titleFromSlug("skip-locked")).toBe("Skip locked");
  });
});
