import { describe, expect, it } from "vitest";
import { canonicalAddress, detectReferences, guessKind, mentionedName, quotedPaperTitle, titleKey } from "./referenceDetect";

const detect = (markdown: string, listed: string[] = [], titles: string[] = []) => detectReferences(markdown, [...listed.map((url) => ({ url })), ...titles.map((title) => ({ url: "", title }))]);

it("treats an arXiv paper's own DOI as its abstract address", () => {
  expect(canonicalAddress("https://doi.org/10.48550/arxiv.2511.09410")).toBe(canonicalAddress("https://arxiv.org/abs/2511.09410v2"));
});

describe("detectReferences", () => {
  it("takes a Markdown link's text as the title and needs no check", () => {
    const [found] = detect("See [the Tokio tutorial](https://tokio.rs/tokio/tutorial) first.");
    expect(found).toMatchObject({ title: "the Tokio tutorial", url: "https://tokio.rs/tokio/tutorial", origin: "link", verify: "none", kind: "article" });
    expect(found.quote).toBe("See [the Tokio tutorial](https://tokio.rs/tokio/tutorial) first.");
  });

  it("asks for a fetched title when the address stands alone, and keeps its brackets and full stop out of it", () => {
    const found = detect("It is described at https://example.com/post/1. Also (see https://example.com/two) for more.");
    expect(found.map((reference) => reference.url)).toEqual(["https://example.com/post/1", "https://example.com/two"]);
    expect(found.every((reference) => reference.verify === "fetch-title" && reference.title === "")).toBe(true);
  });

  it("keeps a closing bracket that belongs to the address", () => {
    expect(detect("https://en.wikipedia.org/wiki/ABA_problem_(computing) is the background.")[0].url).toBe("https://en.wikipedia.org/wiki/ABA_problem_(computing)");
  });

  it("finds an arXiv id, with or without the version, as a paper to look up", () => {
    const found = detect("Proposed in arXiv:2301.12345v2 and again in arXiv: 1706.03762.");
    expect(found.map((reference) => reference.url)).toEqual(["https://arxiv.org/abs/2301.12345", "https://arxiv.org/abs/1706.03762"]);
    expect(found[0]).toMatchObject({ kind: "paper", origin: "arxiv", verify: "paper.lookup" });
  });

  it("finds a DOI and makes its address, without the sentence's full stop", () => {
    const [found] = detect("The proof is in 10.1145/3submission.5 in the end.\nIt is cited as doi 10.1145/3453483.3454032.");
    expect(found.url).toBe("https://doi.org/10.1145/3submission.5");
    expect(detect("cited as 10.1145/3453483.3454032.")[0].url).toBe("https://doi.org/10.1145/3453483.3454032");
  });

  it("finds an RFC number and names it", () => {
    const [found] = detect("Caching rules are in RFC 9111, and RFC9110 defines the methods.");
    expect(found).toMatchObject({ title: "RFC 9111", url: "https://www.rfc-editor.org/rfc/rfc9111", verify: "none" });
    expect(detect("RFC 9111 and RFC9110.").map((reference) => reference.title)).toEqual(["RFC 9111", "RFC 9110"]);
  });

  it("lists the crates a Rust block uses, once each, and not the standard library", () => {
    const found = detect("```rust\nuse std::sync::Arc;\nuse tokio::sync::Mutex;\nuse tokio::time;\nuse serde_json::json;\nuse crate::thing;\n```");
    expect(found.map((reference) => reference.title)).toEqual(["tokio", "serde_json"]);
    expect(found[0]).toMatchObject({ url: null, verify: "package.info", ecosystem: "crates", origin: "package" });
  });

  it("lists the npm packages a TypeScript block imports, not relative files or Node built-ins", () => {
    const found = detect('```ts\nimport { z } from "zod";\nimport fs from "node:fs";\nimport x from "./local";\nimport { a } from "@tanstack/react-query/build";\nconst p = require("lodash/fp");\n```');
    expect(found.map((reference) => reference.title)).toEqual(["zod", "@tanstack/react-query", "lodash"]);
    expect(found[0].ecosystem).toBe("npm");
  });

  it("proposes nothing from the markup of a drawing: its namespace, labels and tooltips are not sources", () => {
    const figure = ':::diagram "Boxes"\n<svg viewBox="0 0 640 280" xmlns="http://www.w3.org/2000/svg">\n  <text>RFC 9110</text>\n</svg>\n:::';
    expect(detect(figure)).toEqual([]);
    expect(detect('<img src="https://example.com/a.png" alt="A study titled \'Queues\'">')).toEqual([]);
  });

  it("still proposes the address of an HTML link, and finds it on its own line after a drawing", () => {
    const [found] = detect('<svg xmlns="http://www.w3.org/2000/svg">\n</svg>\n\nRead <a class="x" href="https://example.com/post">this</a>.');
    expect(found).toMatchObject({ url: "https://example.com/post", line: 4 });
  });

  it("keeps an address written between angle brackets", () => {
    expect(detect("See <https://example.com/post>.").map((reference) => reference.url)).toEqual(["https://example.com/post"]);
  });

  it("ignores addresses and numbers inside code", () => {
    const found = detect("Use `https://example.com/a` and see:\n\n```text\nhttps://example.com/b arXiv:2301.12345 RFC 9110\n```");
    expect(found).toEqual([]);
  });

  it("does not take an image's address for a source", () => {
    expect(detect("![diagram](https://example.com/figure.png)")).toEqual([]);
  });

  it("skips what the post already lists, however the address is spelled", () => {
    const markdown = "[Attention](https://arxiv.org/pdf/1706.03762v7) and https://www.youtube.com/watch?v=dQw4w9WgXcQ and [x](https://example.com/new/)";
    const found = detect(markdown, ["https://arxiv.org/abs/1706.03762", "https://youtu.be/dQw4w9WgXcQ"]);
    expect(found.map((reference) => reference.url)).toEqual(["https://example.com/new/"]);
  });

  it("skips a package whose docs or registry page is already listed", () => {
    const found = detect("```rust\nuse tokio::time;\nuse axum::Router;\n```", ["https://docs.rs/tokio/latest/tokio/"]);
    expect(found.map((reference) => reference.title)).toEqual(["axum"]);
  });

  it("reports the same source once even when it is written twice", () => {
    expect(detect("RFC 9110 here and RFC 9110 there, and [again](https://www.rfc-editor.org/rfc/rfc9110)")).toHaveLength(1);
  });

  it("returns the draft's own citations in order, then the packages", () => {
    const found = detect("```rust\nuse tokio::time;\n```\n\nFirst RFC 9110 then https://example.com/x.");
    expect(found.map((reference) => reference.origin)).toEqual(["rfc", "link", "package"]);
  });
});

describe("guessKind", () => {
  it("reads the kind from where the address lives", () => {
    expect(guessKind("https://arxiv.org/abs/1706.03762")).toBe("paper");
    expect(guessKind("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("video");
    expect(guessKind("https://someone.github.io/post")).toBe("blog");
    expect(guessKind("https://blog.rust-lang.org/2024/x")).toBe("blog");
    expect(guessKind("https://doc.rust-lang.org/book/")).toBe("article");
  });
});

describe("canonicalAddress", () => {
  it("treats trailing slashes, www, tracking parameters and fragments as the same address", () => {
    expect(canonicalAddress("https://www.Example.com/a/?utm_source=x#top")).toBe(canonicalAddress("https://example.com/a"));
  });

  it("keeps a parameter that changes the page", () => {
    expect(canonicalAddress("https://example.com/a?id=1")).not.toBe(canonicalAddress("https://example.com/a?id=2"));
  });
});

describe("quoted paper titles", () => {
  // before, title, after, expected: a quoted phrase is a work only when it reads like a title and something around it says so.
  const cases: [string, string, string, boolean][] = [
    ["in the paper", "Simple, Fast, and Practical Non-Blocking Queues", " by Michael and Scott", true],
    ["", "Hazard Pointers: Safe Memory Reclamation", " (Michael, 2004) shows", true],
    ["", "Attention Is All You Need", ", 2017, introduced", true],
    ["as described in", "Lock-Free Data Structures Done Right", " earlier", true],
    ["the essay titled", "Worse Is Better", " argues", true],
    ["", "the simplest thing that could possibly work", " (Beck, 1999)", false],
    ["a function called", "Hello Big World", " prints", false],
    ["he said", "Fast Is Fine", " and left", false],
    ["in the paper", "Hazards", " by Michael", false],
    ["in the paper", "This sentence ends here. Then another begins", " by Michael", false],
    ["see", "Two Words", "", false],
  ];
  it.each(cases)("%s «%s»%s → %s", (before, title, after, expected) => {
    expect(quotedPaperTitle(title, before, after)).toBe(expected);
  });

  it("proposes the title as a paper to look up, with the line it was found on", () => {
    const [found] = detect("The queue follows the paper “Simple, Fast, and Practical Non-Blocking Queues” by Michael and Scott.");
    expect(found).toMatchObject({ kind: "paper", title: "Simple, Fast, and Practical Non-Blocking Queues", url: null, origin: "title", verify: "title.lookup" });
    expect(found.quote).toContain("Michael and Scott");
  });

  it("reads straight quotes too, and skips a directive's quoted attribute", () => {
    expect(detect('See the paper "Hazard Pointers: Safe Memory Reclamation" (Michael, 2004).').map((reference) => reference.title)).toEqual(["Hazard Pointers: Safe Memory Reclamation"]);
    expect(detect(':::callout{title="The Paper Called Nothing" by Michael}\nbody\n:::')).toEqual([]);
  });

  it("skips a title the post already lists under another spelling, and one a link already names", () => {
    const quoted = "In the paper “Hazard Pointers: Safe Memory Reclamation” (Michael, 2004) it is shown.";
    expect(detect(quoted, [], ["Hazard pointers — safe memory reclamation"])).toEqual([]);
    const linked = `${quoted} See [hazard pointers: safe memory reclamation](https://doi.org/10.1109/TPDS.2004.8).`;
    expect(detect(linked).map((reference) => reference.origin)).toEqual(["link"]);
  });
});

describe("“according to X” mentions", () => {
  const names: [string, string | null][] = [
    ["Michael and Scott", "Michael and Scott"],
    ["Michael and Scott,", "Michael and Scott"],
    ["Hennessy & Patterson.", "Hennessy & Patterson"],
    ["Linus’s", "Linus"],
    ["Some", null],
    ["I", null],
    ["Their", null],
  ];
  it.each(names)("%s → %s", (raw, expected) => {
    expect(mentionedName(raw)).toBe(expected);
  });

  it("proposes the name, not the clause that follows it", () => {
    const found = detect("According to Michael and Scott, a queue needs two locks. Also, according to the Rust Reference, aliasing is UB.");
    expect(found.map((reference) => [reference.title, reference.origin, reference.verify, reference.url])).toEqual([
      ["Michael and Scott", "mention", "title.lookup", null],
      ["Rust Reference", "mention", "title.lookup", null],
    ]);
  });

  it("ignores lower-case and pronoun subjects", () => {
    expect(detect("According to some, it works. according to the docs it works. According to us it does not.")).toEqual([]);
  });

  it("proposes a name once, however often it is quoted, and not when the post lists it", () => {
    expect(detect("According to Knuth, x. Later, according to Knuth, y.")).toHaveLength(1);
    expect(detect("According to Knuth, x.", [], ["knuth"])).toEqual([]);
  });
});

describe("titleKey", () => {
  it("ignores case, accents and punctuation but not words", () => {
    expect(titleKey("Hazard Pointers: Safe Memory Reclamation")).toBe(titleKey("hazard pointers — safe memory reclamation"));
    expect(titleKey("Café Queues")).toBe(titleKey("Cafe queues"));
    expect(titleKey("Lock-free queues")).not.toBe(titleKey("Lock free stacks"));
  });
});

describe("where in the draft", () => {
  it("gives the Markdown line, counting past a code block that was taken out", () => {
    const markdown = "Intro.\n\n```rust\nuse tokio::time;\nfn main() {}\n```\n\nSee RFC 9110 here.\n";
    const found = detect(markdown);
    expect(found.find((reference) => reference.origin === "rfc")?.line).toBe(8);
    expect(found.find((reference) => reference.origin === "package")?.line).toBe(3);
  });
});
