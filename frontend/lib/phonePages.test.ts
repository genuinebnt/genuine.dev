import { describe, expect, it } from "vitest";
import { pillAt, readPhonePages, showPhonePages } from "./phonePages";

const tabs = [
  { left: 0, width: 60 },
  { left: 70, width: 100 },
  { left: 180, width: 40 },
];

describe("the pill under a phone's tabs", () => {
  it("stands between the two tabs the pages are between", () => {
    expect(pillAt(tabs, 0.5)).toEqual({ left: 35, width: 80 });
    expect(pillAt(tabs, 2)).toEqual({ left: 180, width: 40 });
  });
  it("stays on the outer tabs while the pages give a little past the end", () => {
    expect(pillAt(tabs, -0.2)).toEqual({ left: 0, width: 60 });
    expect(pillAt(tabs, 2.3)).toEqual({ left: 180, width: 40 });
  });
});

describe("the pages the header shows", () => {
  it("keeps the next page's tabs when the last page leaves after it", () => {
    const before = { tabs: [], at: 0, go: () => undefined };
    const after = { tabs: [], at: 1, go: () => undefined };
    const leave = showPhonePages(before);
    showPhonePages(after);
    leave();
    expect(readPhonePages()).toBe(after);
  });
});
