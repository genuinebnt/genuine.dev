import { describe, expect, it } from "vitest";
import { canonicalAddress, detectReferences, guessKind } from "./referenceDetect";

const detect = (markdown: string, listed: string[] = []) => detectReferences(markdown, listed.map((url) => ({ url })));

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
