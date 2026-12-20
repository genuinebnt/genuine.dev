import { describe, expect, it } from "vitest";
import type { DetectedReference } from "./referenceDetect";
import { draftFromFound, foundName, inBatches, lookupItemFor, statusLabel, type LookupAnswer } from "./referenceLookup";

const base: DetectedReference = { kind: "article", title: "", url: null, origin: "link", verify: "none", quote: "" };
const arxiv: DetectedReference = { ...base, kind: "paper", url: "https://arxiv.org/abs/1706.03762", origin: "arxiv", verify: "paper.lookup" };
const found = (patch: Partial<LookupAnswer>): LookupAnswer => ({ key: "k", status: "found", title: "", author: "", url: null, note: "", ...patch });

describe("lookupItemFor", () => {
  it("asks for nothing when the draft already names the source", () => {
    expect(lookupItemFor({ ...base, title: "RFC 9110", url: "https://www.rfc-editor.org/rfc/rfc9110", origin: "rfc" }, "k")).toBeNull();
  });

  it("sends the identifier, not the address, for a paper", () => {
    expect(lookupItemFor(arxiv, "k")).toEqual({ key: "k", source: "arxiv", value: "1706.03762" });
    expect(lookupItemFor({ ...arxiv, origin: "doi", url: "https://doi.org/10.1145/2488608" }, "k")).toEqual({ key: "k", source: "doi", value: "10.1145/2488608" });
  });

  it("sends a package's name to its own registry, and a bare address as a page", () => {
    expect(lookupItemFor({ ...base, title: "serde", origin: "package", verify: "package.info", ecosystem: "crates" }, "k")).toEqual({ key: "k", source: "crate", value: "serde" });
    expect(lookupItemFor({ ...base, title: "@types/node", origin: "package", verify: "package.info", ecosystem: "npm" }, "k")?.source).toBe("npm");
    expect(lookupItemFor({ ...base, url: "https://a.test/x", verify: "fetch-title" }, "k")).toEqual({ key: "k", source: "page", value: "https://a.test/x" });
  });
});

describe("draftFromFound", () => {
  it("takes the title, authors and address the server found", () => {
    const draft = draftFromFound(arxiv, found({ title: "Attention Is All You Need", author: "Vaswani, Shazeer", url: "https://arxiv.org/abs/1706.03762" }));
    expect(draft).toMatchObject({ kind: "paper", title: "Attention Is All You Need", author: "Vaswani, Shazeer" });
  });

  it("falls back to the identifier the draft gave when nothing was found, never to a made-up title", () => {
    expect(draftFromFound(arxiv, found({ status: "not_found" })).title).toBe("arXiv 1706.03762");
    expect(foundName({ ...base, origin: "doi", url: "https://doi.org/10.1145/2488608" })).toBe("DOI 10.1145/2488608");
    expect(draftFromFound(arxiv).url).toBe("https://arxiv.org/abs/1706.03762");
  });

  it("keeps the fields within what the server accepts", () => {
    expect(draftFromFound(arxiv, found({ title: "x".repeat(500) })).title.length).toBeLessThanOrEqual(200);
  });
});

describe("statusLabel and batches", () => {
  it("says what will happen before a lookup and what it found after", () => {
    expect(statusLabel(arxiv, undefined).text).toBe("will look up");
    expect(statusLabel(arxiv, "asking").text).toBe("looking up…");
    expect(statusLabel(arxiv, found({ status: "unavailable" })).tone).toBe("warn");
    expect(statusLabel(base, undefined).tone).toBe("ok");
  });

  it("splits a long list into requests of ten", () => {
    expect(inBatches(Array.from({ length: 23 }, (_, i) => i)).map((batch) => batch.length)).toEqual([10, 10, 3]);
  });
});
