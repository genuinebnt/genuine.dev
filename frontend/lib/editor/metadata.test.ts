import { describe, expect, it } from "vitest";
import { imageName, measure, mergeTags, slugFrom, slugMayChange, titleNote, uniqueSlug } from "./metadata";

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

describe("slug proposals", () => {
  it("writes a slug in the alphabet the domain accepts and cuts a long one at a word", () => {
    expect(slugFrom("Writing a Lock-Free Queue in Rust!")).toBe("writing-a-lock-free-queue-in-rust");
    expect(slugFrom("  --Ünïcode & symbols--  ")).toBe("n-code-symbols");
    const long = slugFrom("a ".repeat(20) + "word ".repeat(30));
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith("-")).toBe(false);
  });

  it("makes a slug unique by counting up", () => {
    expect(uniqueSlug("queue", new Set(["queue", "queue-2"]))).toBe("queue-3");
    expect(uniqueSlug("queue", new Set(["other"]))).toBe("queue");
  });

  it("never offers a new address for a document that is or was published", () => {
    expect(slugMayChange("draft", "draft")).toBe(true);
    expect(slugMayChange("published", "draft")).toBe(false);
    expect(slugMayChange("draft", "published")).toBe(false);
  });
});
