import { describe, expect, it } from "vitest";
import { LinkTooLong, qrModules } from "./qr";

const sizeOf = (length: number) => qrModules("x".repeat(length)).length;

describe("qrModules", () => {
  it("grows to the smallest version that holds the link (level M byte capacities)", () => {
    expect([14, 15, 26, 27, 42, 43, 62, 84, 106, 122, 123, 152, 180, 213].map(sizeOf)).toEqual([21, 25, 25, 29, 29, 33, 33, 37, 41, 45, 49, 49, 53, 57]);
  });

  it("refuses a link that does not fit instead of drawing a wrong code", () => {
    expect(() => qrModules("x".repeat(214))).toThrow(LinkTooLong);
  });

  it("draws the three finder squares and the dark module", () => {
    const grid = qrModules("https://example.com/a");
    const n = grid.length;
    for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      expect(grid[y][x] && grid[y][x + 6] && grid[y + 6][x] && grid[y + 6][x + 6]).toBe(true);
      expect(grid[y + 1][x + 1]).toBe(false);
      expect(grid[y + 3][x + 3]).toBe(true);
    }
    expect(grid[n - 8][8]).toBe(true);
  });

  it("is the same code for the same link", () => {
    expect(qrModules("https://example.com/a")).toEqual(qrModules("https://example.com/a"));
  });
});
