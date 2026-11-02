import { describe, expect, it } from "vitest";
import { singleUrl } from "./clipboard";

describe("singleUrl", () => {
  it("accepts one http(s) address, trimmed, and nothing else", () => {
    expect(singleUrl(" https://example.com/a?b=1\n")).toBe("https://example.com/a?b=1");
    expect(singleUrl("http://example.com")).toBe("http://example.com");
    expect(singleUrl("see https://example.com")).toBeNull();
    expect(singleUrl("javascript:alert(1)")).toBeNull();
    expect(singleUrl("example.com")).toBeNull();
  });
});
