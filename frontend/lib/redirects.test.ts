import { describe, expect, it } from "vitest";
import { normalisePath, rewriteOldTags } from "./redirects";

describe("normalisePath", () => {
  it("makes an address with and without a trailing slash the same rule key", () => {
    expect(normalisePath("/writing/old/")).toBe("/writing/old");
    expect(normalisePath("/writing/old")).toBe("/writing/old");
  });

  it("keeps the root as a single slash", () => {
    expect(normalisePath("/")).toBe("/");
  });
});

describe("rewriteOldTags", () => {
  const aliases = new Map([["rustlang", "rust"]]);

  it("replaces an old spelling, whatever its case, and keeps every other parameter", () => {
    const next = rewriteOldTags(new URLSearchParams("tag=RustLang&sort=oldest"), aliases);
    expect(next?.toString()).toBe("tag=rust&sort=oldest");
  });

  it("is null when no tag is an old spelling", () => {
    expect(rewriteOldTags(new URLSearchParams("tag=go"), aliases)).toBeNull();
  });
});
