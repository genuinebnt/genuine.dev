import { describe, expect, it } from "vitest";
import { imageName, measure, mergeTags, titleNote } from "./metadata";

describe("mergeTags", () => {
  it("adds new tags in lower case and skips ones already on the document, whatever their case", () => {
    expect(mergeTags("Rust, concurrency", ["rust", "Lock-Free", "lock-free", " "])).toBe("Rust, concurrency, lock-free");
  });

  it("starts the list when there are no tags yet", () => {
    expect(mergeTags("", ["rust"])).toBe("rust");
  });
});

describe("measure", () => {
  it("says how long the text is and whether it fits the summary", () => {
    expect(measure("a".repeat(148))).toEqual({ label: "148 of 160 characters", fits: true });
    expect(measure("a".repeat(161)).fits).toBe(false);
    expect(measure("  ").fits).toBe(false);
  });
});

describe("titleNote", () => {
  it("warns when a title is missing or longer than a result shows", () => {
    expect(titleNote("").warn).toBe(true);
    expect(titleNote("Writing a lock-free queue in Rust").warn).toBe(false);
    expect(titleNote("w".repeat(70)).label).toContain("cut it near 60");
  });
});

describe("imageName", () => {
  it("names an image by its file, without folders or a query", () => {
    expect(imageName("/uploads/2026/queue%20diagram.png?v=2")).toBe("queue diagram.png");
  });
});
