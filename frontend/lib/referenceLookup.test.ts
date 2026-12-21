import { describe, expect, it } from "vitest";
import type { DetectedReference } from "./referenceDetect";
import { draftFromFound, draftFromSuggestion, foundName, inBatches, lookupItemFor, newSuggestions, resolvesToListed, searchSummary, statusLabel, suggestionQuery, type LookupAnswer, type Suggested } from "./referenceLookup";

const base: DetectedReference = { kind: "article", title: "", url: null, origin: "link", verify: "none", quote: "", line: 1 };
const arxiv: DetectedReference = { ...base, kind: "paper", url: "https://arxiv.org/abs/1706.03762", origin: "arxiv", verify: "paper.lookup" };
const found = (patch: Partial<LookupAnswer>): LookupAnswer => ({ key: "k", status: "found", title: "", author: "", url: null, note: "", version: null, ...patch });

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

describe("suggestions", () => {
  const paper = (url: string, title = "T"): Suggested => ({ title, author: "A", url, year: 2004, source: "OpenAlex", kind: "paper" });

  it("searches for the title and the first two tags", () => {
    expect(suggestionQuery("  Lock-free queues ", ["rust", "concurrency", "ai"])).toBe("Lock-free queues rust concurrency");
    expect(suggestionQuery("", [])).toBe("");
  });

  it("never exceeds what the server accepts", () => {
    expect(suggestionQuery("word ".repeat(80), []).length).toBeLessThanOrEqual(200);
  });

  it("drops what is listed under another spelling, what was dismissed, and repeats across indexes", () => {
    const results = [paper("https://arxiv.org/abs/1706.03762"), paper("https://doi.org/10.1109/TPDS.2004.8"), paper("https://www.arxiv.org/abs/1706.03762v2"), paper("https://doi.org/10.1/x")];
    const dismissed = new Set(["doi.org/10.1/x"]);
    expect(newSuggestions(results, [{ url: "https://doi.org/10.1109/TPDS.2004.8" }], dismissed).map((r) => r.url)).toEqual(["https://arxiv.org/abs/1706.03762"]);
  });

  it("adds a suggestion as a paper with its authors", () => {
    expect(draftFromSuggestion(paper("https://doi.org/10.1/x", "Hazard pointers"))).toMatchObject({ kind: "paper", title: "Hazard pointers", author: "A" });
  });

  it("files documentation as an article and a talk as a video, and keeps the index's summary as the note", () => {
    const docs: Suggested = { ...paper("https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal", "AbortSignal"), kind: "article", summary: "A signal that can abort a request." };
    expect(draftFromSuggestion(docs)).toMatchObject({ kind: "article", note: "A signal that can abort a request." });
    expect(draftFromSuggestion({ ...paper("https://media.ccc.de/v/x"), kind: "video" }).kind).toBe("video");
  });
});

describe("quoted titles and named sources", () => {
  const quoted: DetectedReference = { ...base, kind: "paper", title: "Hazard Pointers: Safe Memory Reclamation", origin: "title", verify: "title.lookup" };
  const mention: DetectedReference = { ...base, title: "Michael and Scott", origin: "mention", verify: "title.lookup" };

  it("asks the server to find the work by its title", () => {
    expect(lookupItemFor(quoted, "k")).toEqual({ key: "k", source: "title", value: "Hazard Pointers: Safe Memory Reclamation" });
  });

  it("says a title nobody has is not a source yet, and never invents an address for it", () => {
    expect(statusLabel(mention, found({ status: "not_found" })).tone).toBe("warn");
    const draft = draftFromFound(mention, found({ status: "not_found" }));
    expect(draft).toMatchObject({ title: "Michael and Scott", url: "" });
  });

  it("takes the address and the kind from what a named source resolved to", () => {
    const draft = draftFromFound(mention, found({ title: "Simple, Fast, and Practical Non-Blocking Queues", url: "https://arxiv.org/abs/1234.56789", author: "Michael, Scott" }));
    expect(draft).toMatchObject({ kind: "paper", url: "https://arxiv.org/abs/1234.56789", title: "Simple, Fast, and Practical Non-Blocking Queues" });
  });

  it("recognises an answer that is already on the list under another spelling of the address", () => {
    const answer = found({ url: "https://doi.org/10.1109/TPDS.2004.8" });
    expect(resolvesToListed(answer, [{ url: "https://www.doi.org/10.1109/tpds.2004.8/" }])).toBe(true);
    expect(resolvesToListed(found({ status: "not_found" }), [{ url: "https://x.test" }])).toBe(false);
  });
});

describe("searchSummary", () => {
  const base = { results: [], searched: ["arXiv", "OpenAlex"], failed: [], found: 11, kept: 4, budget: { used: 2, limit: 20 }, model_line: true, model_note: null };

  it("says what was searched, how many results survived the checks, and the day's budget", () => {
    expect(searchSummary(base)).toBe("Searched arXiv, OpenAlex · 4 results kept of 11 · budget 2 of 20 searches today");
  });

  it("names an index that did not answer and uses the singular", () => {
    expect(searchSummary({ ...base, failed: ["arXiv"], kept: 1 })).toBe("Searched OpenAlex (arXiv did not answer) · 1 result kept of 11 · budget 2 of 20 searches today");
  });
});

describe("a suggestion tied to the passage it supports", () => {
  const suggestion: Suggested = { title: "Hazard pointers", author: "Michael", url: "https://doi.org/10.1109/TPDS.2004.8", year: 2004, source: "OpenAlex", kind: "paper", verification: "checked" };

  it("carries the anchor into the row, and none when it is added plainly", () => {
    const cite = { quote: "a recycled address looks identical" };
    expect(draftFromSuggestion(suggestion, cite).cite).toEqual(cite);
    expect(draftFromSuggestion(suggestion).cite).toBeNull();
  });
});
