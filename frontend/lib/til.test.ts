import { describe, expect, it } from "vitest";
import { tilDay, tilDetail } from "./til";

describe("tilDay", () => {
  it("shows the month and day, and nothing for an unpublished note", () => {
    expect(tilDay("2026-10-30")).toBe("Oct 30");
    expect(tilDay(null)).toBe("");
  });
});

describe("tilDetail", () => {
  it("joins the summary and the topic, skipping what a note lacks", () => {
    expect(tilDetail({ summary: "--retries 2", metadata: { topic: "rust" } }, "Rust")).toBe("--retries 2 · Rust");
    expect(tilDetail({ summary: null, metadata: { topic: "rust" } }, "Rust")).toBe("Rust");
    expect(tilDetail({ summary: "just this", metadata: {} }, "Rust")).toBe("just this");
  });
});
