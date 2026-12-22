import { describe, expect, it } from "vitest";
import { LIMIT_FIELDS, limitText, readLimit } from "./runLimits";

const steps = LIMIT_FIELDS[0];
const tokens = LIMIT_FIELDS[2];

describe("readLimit", () => {
  it("reads blank as the agent's own and a number in range as a limit", () => {
    expect(readLimit("  ", steps)).toEqual({ ok: true, value: null });
    expect(readLimit("24", steps)).toEqual({ ok: true, value: 24 });
  });

  it("accepts the thousands separator the board shows in tokens", () => {
    expect(readLimit("60,000", tokens)).toEqual({ ok: true, value: 60000 });
    expect(limitText(60000)).toBe("60,000");
  });

  it("says the range when the text is not a whole number in it", () => {
    for (const text of ["0", "101", "2.5", "many", "-3"]) {
      const read = readLimit(text, steps);
      expect(read.ok).toBe(false);
      if (!read.ok) expect(read.problem).toMatch(/Steps must be a whole number from 1 to 100/);
    }
  });
});
