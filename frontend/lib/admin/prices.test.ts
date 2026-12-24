import { describe, expect, it } from "vitest";
import { priceStanding, readPrice, type Price } from "./prices";

const NONE: Price = { input: null, output: null };

describe("a price as it is typed", () => {
  it.each([
    ["0.30", 0.3],
    ["$ 3", 3],
    ["0,30", 0.3],
    ["1,250", 1250],
    [".5", 0.5],
    ["", null],
  ])("reads %j", (typed, value) => {
    expect(readPrice(typed)).toEqual({ ok: true, value });
  });

  it.each(["free", "-1", "1.2.3", "20000"])("refuses %j", (typed) => {
    expect(readPrice(typed).ok).toBe(false);
  });
});

describe("how far a price can be trusted", () => {
  const model = { provider: "anthropic", model: "new" } as const;
  const LIST: Price = { input: 1, output: 2 };

  it("is known from the list, or from the owner on every side the list leaves out", () => {
    expect(priceStanding({ ...model, listed: LIST, assumed: NONE, own: { input: 0.5, output: null } })).toBe("known");
    expect(priceStanding({ ...model, listed: NONE, assumed: LIST, own: { input: 0, output: 0 } })).toBe("known");
  });

  it("is assumed while one side is still a guess", () => {
    expect(priceStanding({ ...model, listed: NONE, assumed: LIST, own: { input: 1, output: null } })).toBe("assumed");
  });

  it("is missing when a side has nothing to count with", () => {
    expect(priceStanding({ ...model, listed: NONE, assumed: NONE, own: { input: 1, output: null } })).toBe("missing");
  });
});
