import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import DrawnCover from "../../components/cover/DrawnCover";
import { MOTIF_DRAWS } from "../../components/cover/motifs";
import { MEASURED_BOXES } from "../../components/cover/motifs/fit.generated";
import { fittedViewBox, isCompact } from "../../components/cover/fit";
import { COVER_INSTRUCTION, COVER_OPTIONS, coverBriefText, parseCoverAnswer } from "./ai";
import { COVER_LIBRARY } from "./library";
import { parseCover } from "./schema";
import { RETIRED_MOTIFS, hashText, parseCoverSpec } from "./spec";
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
        expect(renderToStaticMarkup(createElement(DrawnCover, { spec: { motif: id, seed } }))).toContain("<svg");
      }
    }
  });

  it("keeps every list item keyed when a drawing is spread across the wide canvas", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const { id } of COVER_LIBRARY) renderToStaticMarkup(createElement(DrawnCover, { spec: { motif: id, seed: 7 } }));
    expect(errors.mock.calls.map((call) => String(call[0])).filter((message) => message.includes("key"))).toEqual([]);
    errors.mockRestore();
  });

  it("gives each of a cover's two drawings keyframes of its own, so neither moves by the other's distances", () => {
    for (const { id } of COVER_LIBRARY) {
      const markup = renderToStaticMarkup(createElement(DrawnCover, { spec: { motif: id, seed: 7 } }));
      const bodies = new Map<string, string>();
      for (const [, name, body] of markup.matchAll(/@keyframes ([\w-]+)\{((?:[^{}]*\{[^}]*\})*)\}/g)) {
        expect(bodies.get(name) ?? body, `${id}: ${name}`).toBe(body);
        bodies.set(name, body);
      }
      for (const [, name] of markup.matchAll(/animation-name:([\w-]+)/g)) expect(bodies.has(name), `${id}: ${name}`).toBe(true);
    }
  });

  it("draws the same markup for the same seed and a different one for another", () => {
    const draw = (seed: number) => renderToStaticMarkup(createElement(DrawnCover, { spec: { motif: "sec-scan", seed } }));
    expect(draw(5)).toBe(draw(5));
    expect(draw(5)).not.toBe(draw(6));
  });
});

describe("cover framing", () => {
  it("has a measured drawing extent for every catalogue entry (run cover-sheet/fit.mjs --write after a new motif)", () => {
    expect(COVER_LIBRARY.map((entry) => entry.id).filter((id) => !MEASURED_BOXES[id])).toEqual([]);
  });

  it("crops to the drawing plus a margin, centred in its canvas", () => {
    expect(fittedViewBox("narrow", [60, 50, 180, 100])).toBe("50 40 140 70");
  });

  it("never crops closer than the zoom limit, so a lone shape is not blown up", () => {
    const [, , width, height] = fittedViewBox("narrow", [110, 70, 130, 80]).split(" ").map(Number);
    expect(width).toBeGreaterThan(100);
    expect(height).toBeGreaterThan(50);
  });

  it("shows the whole canvas when a motif has no measurement yet", () => {
    expect(fittedViewBox("wide", undefined)).toBe("0 12 360 126");
  });

  it("keeps the crop inside the canvas when the drawing touches an edge", () => {
    const [x, y, width, height] = fittedViewBox("narrow", [0, 12, 240, 138]).split(" ").map(Number);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(240);
    expect(y).toBeGreaterThanOrEqual(12);
    expect(y + height).toBeLessThanOrEqual(138);
  });
});

describe("compact covers", () => {
  it("keeps a roughly square drawing on the narrow canvas, even in a wide card", () => {
    expect(isCompact("ds-ring-buffer", [60, 30, 170, 130])).toBe(true);
  });

  it("spreads a flat drawing across the wide canvas", () => {
    expect(isCompact("alg-bubble-sort", [14, 23, 222, 126])).toBe(false);
  });

  it("does not make a drawing compact that would run under the badge", () => {
    expect(isCompact("sys-ray-trace", [19, 12, 229, 138])).toBe(false);
  });

  it("keeps drawings built on circles compact whatever their measure, since the wide canvas would stretch them", () => {
    expect(isCompact("hash-consistent-ring", undefined)).toBe(false);
    expect(isCompact("rust-trait", undefined)).toBe(true);
  });

  it("emits one drawing for a compact cover and two for a flat one", () => {
    const svgs = (motif: string) => renderToStaticMarkup(createElement(DrawnCover, { spec: { motif, seed: 7 } })).match(/<svg /g)?.length;
    expect(svgs("ds-ring-buffer")).toBe(1);
    expect(svgs("alg-bubble-sort")).toBe(2);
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

describe("parseCoverSpec", () => {
  it("reads a stored cover without the catalogue, retiring old ids", () => {
    expect(parseCoverSpec({ motif: "devops-branches", seed: 3 })).toEqual({ motif: "tip-git-branch", seed: 3 });
  });

  it("keeps an id the catalogue no longer lists, for the renderer to fall back from", () => {
    expect(parseCoverSpec({ motif: "gone-motif", seed: 1 })).toEqual({ motif: "gone-motif", seed: 1 });
  });

  it.each([[{ motif: "<svg onload=x>", seed: 1 }], [{ motif: "Sec-Rop", seed: 1 }], [{ motif: "sec-rop", seed: 0.5 }], [{ motif: "sec--rop", seed: 1 }]])("rejects %j", (value) => {
    expect(parseCoverSpec(value)).toBeUndefined();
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

describe("coverBriefText", () => {
  it("asks for nothing when the brief is blank", () => {
    expect(coverBriefText("  \n ")).toBe("");
  });

  it("keeps the brief to one line and a bounded length", () => {
    const line = coverBriefText(`something   about\nqueues ${"x".repeat(500)}`);
    expect(line).toContain("something about queues");
    expect(line.includes("\n")).toBe(false);
    expect(line.length).toBeLessThan(420);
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

  it("lists every catalogue animation in the options sent with the article", () => {
    for (const { id } of COVER_LIBRARY) expect(COVER_OPTIONS).toContain(id);
  });

  it("keeps the instruction short: the server refuses a long one and the options are data", () => {
    // 349 options once made the instruction 33,000 characters, so every post opened in the editor failed
    // with "instruction must be at most N characters".
    expect(COVER_INSTRUCTION.length).toBeLessThan(1_500);
    expect(COVER_OPTIONS.length).toBeGreaterThan(20_000);
  });
});
