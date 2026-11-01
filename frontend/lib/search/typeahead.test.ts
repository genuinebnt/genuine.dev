import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { boundedEditDistance, normalize, TypeaheadIndex } from "./typeahead";

const index = new TypeaheadIndex([
  { id: "queue", title: "Writing a lock-free queue from scratch", tags: ["rust", "concurrency"] },
  { id: "skip", title: "What SKIP LOCKED actually does", tags: ["postgres", "queues"] },
  { id: "raft", title: "Raft leader election, step by step", tags: ["distributed"] },
  { id: "cafe", title: "Café-grade espresso at home", tags: [] },
]);

const ids = (query: string) => index.search(query).map((hit) => hit.id);

describe("TypeaheadIndex", () => {
  it("finds a word from its first letters", () => {
    expect(ids("que")[0]).toBe("queue");
  });

  it("puts a title match above a tag match", () => {
    expect(ids("queue")).toEqual(["queue", "skip"]);
    expect(index.search("queue")[1].field).toBe("tag");
  });

  it("forgives a typo in a longer word", () => {
    expect(ids("concurency")).toEqual(["queue"]);
    expect(ids("electoin")).toEqual(["raft"]);
  });

  it("needs every typed word to match", () => {
    expect(ids("raft leader")).toEqual(["raft"]);
    expect(ids("raft postgres")).toEqual([]);
  });

  it("ignores accents and case", () => {
    expect(ids("CAFE")).toEqual(["cafe"]);
  });

  it("finds nothing for nothing", () => {
    expect(index.search("   ")).toEqual([]);
    expect(ids("zzzz")).toEqual([]);
  });

  it("always finds an entry by its exact title", () => {
    fc.assert(
      fc.property(fc.array(fc.string({ minLength: 1, maxLength: 24 }), { minLength: 1, maxLength: 12 }), (titles) => {
        const entries = titles.map((title, i) => ({ id: String(i), title, tags: [] }));
        const corpus = new TypeaheadIndex(entries);
        for (const entry of entries) {
          if (normalize(entry.title).match(/[\p{L}\p{N}]/u) === null) continue;
          expect(corpus.search(entry.title, entries.length).map((h) => h.id)).toContain(entry.id);
        }
      }),
    );
  });
});

describe("boundedEditDistance", () => {
  it("matches the full distance whenever that is within the bound", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 10 }), fc.string({ maxLength: 10 }), (a, b) => {
        const exact = boundedEditDistance(a, b, 20);
        const bounded = boundedEditDistance(a, b, 2);
        expect(bounded).toBe(exact <= 2 ? exact : 3);
      }),
    );
  });
});
