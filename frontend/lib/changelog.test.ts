import { describe, expect, it } from "vitest";
import { newSince } from "./changelog";

const items = [
  { id: "c", date: "2026-12-22" },
  { id: "b", date: "2026-12-21" },
  { id: "a", date: "2026-12-20" },
];

describe("newSince", () => {
  it("counts the entries above the newest one seen last time", () => {
    expect(newSince(items, { day: "2026-12-21", top: "b" })).toBe(1);
    expect(newSince(items, { day: "2026-12-22", top: "c" })).toBe(0);
  });

  it("falls back to the day when that entry is not among them", () => {
    expect(newSince(items, { day: "2026-12-20", top: "gone" })).toBe(2);
  });
});
