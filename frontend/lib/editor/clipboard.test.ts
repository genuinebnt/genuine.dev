import { describe, expect, it } from "vitest";
import { pageAt, singleUrl } from "./clipboard";

describe("singleUrl", () => {
  it("accepts one http(s) address, trimmed, and nothing else", () => {
    expect(singleUrl(" https://example.com/a?b=1\n")).toBe("https://example.com/a?b=1");
    expect(singleUrl("http://example.com")).toBe("http://example.com");
    expect(singleUrl("see https://example.com")).toBeNull();
    expect(singleUrl("javascript:alert(1)")).toBeNull();
    expect(singleUrl("example.com")).toBeNull();
  });
});

describe("pageAt", () => {
  const pages = [
    { slug: "queues", kind: "post", title: "Queues" },
    { slug: "ownership", kind: "wiki", title: "Ownership", metadata: { wiki: { book: "rust" } } },
  ];
  const at = (url: string) => pageAt(url, ["https://blog.example"], pages)?.slug ?? null;

  it("knows this site's pages by their address", () => {
    expect(at("https://blog.example/writing/queues/")).toBe("queues");
    expect(at("https://blog.example/wiki/rust/ownership")).toBe("ownership");
  });

  it("leaves other sites, unknown pages and places inside a page as links", () => {
    expect(["https://other.example/writing/queues", "https://blog.example/writing/none", "https://blog.example/writing/queues#why"].map(at)).toEqual([null, null, null]);
  });
});
