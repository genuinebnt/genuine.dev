import { describe, expect, it } from "vitest";
import { escapeLine, lineClasses } from "./lineMarks";

describe("lineClasses", () => {
  it("names a line by every marker that covers it", () => {
    const marks = { highlight: [[2, 3]], ins: [[3, 3]], del: [], lit: [[1, 2]] } as const;
    expect(lineClasses(1, marks)).toBe("foc");
    expect(lineClasses(2, marks)).toBe("hl foc");
    expect(lineClasses(3, marks)).toBe("hl add");
    expect(lineClasses(4, marks)).toBe("");
  });
});

describe("escapeLine", () => {
  it("keeps code from becoming markup", () => {
    expect(escapeLine("a < b && c > d")).toBe("a &lt; b &amp;&amp; c &gt; d");
  });
});
