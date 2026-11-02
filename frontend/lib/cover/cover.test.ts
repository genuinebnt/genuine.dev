import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { CoverArt } from "../../components/cover/CoverArt";
import { MOTIF_DRAWS } from "../../components/cover/motifs";
import { COVER_INSTRUCTION, parseCoverAnswer } from "./ai";
import { COVER_LIBRARY } from "./library";
import { hashText, parseCover } from "./schema";
import { RETIRED_MOTIFS } from "./library";
import { LANGUAGE_HINTS, readMarkdown, suggestCovers, type CoverContext } from "./suggest";

const post = (overrides: Partial<CoverContext>): CoverContext => ({
  slug: "a-post", title: "", summary: "", headings: [], tags: [], codeLanguages: [], body: "", topic: "", ...overrides,
});

describe("cover catalogue", () => {
  it("has a drawing for every catalogue entry and none without one", () => {
    expect(COVER_LIBRARY.map((entry) => entry.id).sort()).toEqual(Object.keys(MOTIF_DRAWS).sort());
  });

  it("only hints at animations that exist for a code language", () => {
    const ids = new Set(COVER_LIBRARY.map((entry) => entry.id));
    for (const id of Object.values(LANGUAGE_HINTS)) expect(ids.has(id)).toBe(true);
  });

  it("draws every animation to markup without throwing, for several seeds", () => {
    for (const { id } of COVER_LIBRARY) {
      for (const seed of [0, 7, 123456789, 0xffffffff]) {
        expect(renderToStaticMarkup(createElement(CoverArt, { spec: { motif: id, seed } }))).toContain("<svg");
      }
    }
  });

  it("draws the same markup for the same seed and a different one for another", () => {
    const draw = (seed: number) => renderToStaticMarkup(createElement(CoverArt, { spec: { motif: "sec-scan", seed } }));
    expect(draw(5)).toBe(draw(5));
    expect(draw(5)).not.toBe(draw(6));
  });
});

describe("parseCover", () => {
  it("accepts a known motif with an integer seed", () => {
    expect(parseCover({ motif: "sec-rop", seed: 42 })).toEqual({ motif: "sec-rop", seed: 42 });
  });

  it.each([
    [{ motif: "<script>alert(1)</script>", seed: 1 }],
    [{ motif: "sec-rop", seed: 1.5 }],
    [{ motif: "sec-rop", seed: -1 }],
    [{ motif: "sec-rop", seed: 2 ** 32 }],
    [{ motif: "sec-rop" }],
    ["sec-rop"],
    [null],
  ])("rejects %j", (value) => {
    expect(parseCover(value)).toBeUndefined();
  });

  it("maps a retired animation id to its replacement so a pinned cover survives", () => {
    expect(parseCover({ motif: "devops-branches", seed: 3 })).toEqual({ motif: "tip-git-branch", seed: 3 });
  });

  it("only retires ids to animations that still exist", () => {
    const ids = new Set(COVER_LIBRARY.map((entry) => entry.id));
    for (const [retired, replacement] of Object.entries(RETIRED_MOTIFS)) {
      expect(ids.has(retired)).toBe(false);
      expect(ids.has(replacement)).toBe(true);
    }
  });

  it("keeps only the motif and seed of a richer object", () => {
    expect(parseCover({ motif: "sec-rop", seed: 3, svg: "<svg onload=x>" })).toEqual({ motif: "sec-rop", seed: 3 });
  });
});

describe("suggestCovers", () => {
  it("ranks by the article's own idea, not its topic", () => {
    const heap = post({ title: "Heap overflow in glibc", tags: ["heap", "exploit"], topic: "rust", topicCover: "rust" });
    const lifetimes = post({ slug: "other", title: "Lifetimes demystified", headings: ["Why 'a exists"], topic: "rust", topicCover: "rust" });
    expect(suggestCovers(heap)[0].spec.motif).toBe("sec-heap-overflow");
    expect(suggestCovers(lifetimes)[0].spec.motif).toBe("rust-lifetimes");
  });

  it("is stable for one post and offers different seeds after a shuffle", () => {
    const context = post({ title: "ROP chains" });
    expect(suggestCovers(context)).toEqual(suggestCovers(context));
    expect(suggestCovers(context, 4, 1)[0].spec.seed).not.toBe(suggestCovers(context, 4, 0)[0].spec.seed);
  });

  it("still offers options when nothing in the article matches", () => {
    expect(suggestCovers(post({ title: "Notes" }), 4)).toHaveLength(4);
  });

  it("leads with the topic's own family when nothing matches", () => {
    const options = suggestCovers(post({ title: "Thoughts on a quiet week", topicCover: "rust" }), 4);
    expect(options.map(({ spec }) => spec.motif).every((motif) => motif.startsWith("rust-"))).toBe(true);
  });

  it.each([
    ["Building a lock-free queue in Rust", "rust-cas"],
    ["GitOps with Argo CD", "devops-gitops"],
    ["Git branching strategies for small teams", "tip-git-branch"],
    ["Dijkstra's algorithm explained", "alg-dijkstra"],
    ["Dynamic programming: knapsack", "alg-knapsack"],
    ["Why I switched my blog to Postgres", "db-planner"],
    ["What is a monad? Option and Result in Rust", "rust-trait"],
    ["Rate limiting APIs with token buckets", "web-rate-limit"],
    ["Demystifying OAuth 2.0", "web-oauth"],
    ["How HNSW makes vector search fast", "vec-hnsw"],
  ])("suggests a fitting animation for %j", (title, expected) => {
    const motifs = suggestCovers(post({ title, slug: title }), 4).map(({ spec }) => spec.motif);
    expect(motifs).toContain(expected);
  });

  it("reads headings and code languages from Markdown", () => {
    const read = readMarkdown("# Title\n\n## Parsing\n\n```sql\nselect 1;\n```\n");
    expect(read.headings).toEqual(["Title", "Parsing"]);
    expect(read.codeLanguages).toEqual(["sql"]);
  });
});

describe("parseCoverAnswer", () => {
  it("takes a motif, seed and short reason from a JSON answer", () => {
    const answer = parseCoverAnswer('Sure! {"motif":"sec-xss","seed":9,"why":"Any change flips the whole digest"}');
    expect(answer).toEqual({ spec: { motif: "sec-xss", seed: 9 }, reason: "Any change flips the whole digest" });
  });

  it("rejects answers outside the schema", () => {
    expect(parseCoverAnswer('{"motif":"<svg onload=alert(1)>","seed":1}')).toBeNull();
    expect(parseCoverAnswer("no json here")).toBeNull();
  });

  it("strips markup characters from the reason", () => {
    expect(parseCoverAnswer('{"motif":"sec-scan","seed":1,"why":"<b>bold</b>"}')?.reason).not.toMatch(/[<>]/);
  });

  it("lists every catalogue animation in the instruction", () => {
    for (const { id } of COVER_LIBRARY) expect(COVER_INSTRUCTION).toContain(id);
  });
});

describe("sample post covers", () => {
  const table = readFileSync(new URL("../../../backend/src/infra/seed_covers.rs", import.meta.url), "utf8");
  const picks = [...table.matchAll(/\(\s*"([a-z0-9-]+)",\s*"([a-z0-9-]+)",\s*(\d+),?\s*\)/g)].map(([, slug, motif, seed]) => ({ slug, motif, seed: Number(seed) }));

  it("names only animations that exist, with the seed the editor would offer first", () => {
    expect(picks.length).toBeGreaterThan(20);
    for (const { slug, motif, seed } of picks) {
      expect(parseCover({ motif, seed }), slug).toEqual({ motif, seed });
      expect(seed, slug).toBe(hashText(`${slug}|${motif}|0`));
    }
  });
});
