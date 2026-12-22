import { describe, expect, it } from "vitest";
import { rowsOf, toggled, totalChars, totalSize, type Given } from "./given";

const sheet: Given = { kind: "style_sheet", count: 1, chars: 4400, names: [] };
const earlier: Given = { kind: "earlier", count: 3, chars: 900, names: ["Plan the series"] };

describe("what the model was given", () => {
  it("is listed in one order, with its count and size", () => {
    expect(rowsOf([earlier, sheet], []).map((row) => [row.label, row.size])).toEqual([
      ["Style sheet", "4,400 characters"],
      ["This conversation (3)", "900 characters"],
    ]);
  });

  it("keeps a row for what was taken out, so it can be put back", () => {
    expect(rowsOf([sheet], ["memories"])).toMatchObject([{ kind: "style_sheet", out: false }, { kind: "memories", out: true, size: null }]);
    expect(toggled(["memories"], "memories")).toEqual([]);
  });

  it("leaves files out of the total, because its limit does not cover them", () => {
    expect(totalChars([sheet, { kind: "files", count: 1, chars: 90_000, names: ["log.txt"] }])).toBe(4400);
  });

  it("says the exact total, against the limit only when that is known", () => {
    expect(totalSize(12_340, 48_000)).toBe("12,340 of 48,000 characters");
    expect(totalSize(1, 0)).toBe("1 character");
  });
});
