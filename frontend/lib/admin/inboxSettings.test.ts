import { describe, expect, it } from "vitest";
import { readCap } from "./inboxSettings";

describe("the inbox cap", () => {
  it("takes a whole number from one to the ceiling and says why otherwise", () => {
    expect(readCap(" 50 ")).toEqual({ ok: true, value: 50 });
    for (const text of ["", "0", "201", "2.5", "many"]) expect(readCap(text).ok).toBe(false);
  });
});
