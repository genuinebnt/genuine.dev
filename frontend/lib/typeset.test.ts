import { describe, expect, it } from "vitest";
import { typesetFormulas } from "./typeset";

describe("typesetFormulas", () => {
  it("draws a block of maths and the formulas of a sentence in place", () => {
    const html = typesetFormulas('<div class="math-block" data-math="display">\\frac{1}{2}</div><p>Takes <span data-math-style="inline">O(n)</span>.</p>');
    expect(html).toMatch(/^<div class="math-block" data-math="display"><span class="katex-display">.*<\/div><p>Takes <span data-math-style="inline"><span class="katex">/);
    expect(html.endsWith("</span>.</p>")).toBe(true);
  });

  it("reads the renderer's escapes as the TeX they stand for", () => {
    expect(typesetFormulas('<span data-math-style="inline">a &lt; b \\&amp; c</span>')).toContain('<annotation encoding="application/x-tex">a &lt; b \\&amp; c</annotation>');
  });

  it("shows TeX that cannot be drawn instead of failing the page", () => {
    expect(typesetFormulas('<span data-math-style="inline">\\frac{</span>')).toContain("katex-error");
  });

  it("leaves everything else alone, code that shows the markup too", () => {
    const code = "<pre>&lt;span data-math-style=&quot;inline&quot;&gt;x&lt;/span&gt;</pre>";
    expect(typesetFormulas(code)).toBe(code);
  });
});
