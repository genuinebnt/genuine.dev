import { describe, expect, it } from "vitest";
import { auditMarkdown, newFindings } from "./audit";

const SVG = (inner: string) => `<svg viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

describe("auditMarkdown", () => {
  it("passes a callout and a captioned figure that use theme tokens", () => {
    const markdown = `:::callout tip "Cache"\nWarm it first.\n:::\n\n:::diagram "A box"\n${SVG('<rect fill="var(--acc-bg)" stroke="var(--acc)"/>')}\n:::`;
    expect(auditMarkdown(markdown)).toEqual([]);
  });

  it("flags an image with no alt text, in a paragraph or inside a block", () => {
    expect(auditMarkdown("![](/u/a.png)")).toEqual([{ rule: "alt-text", line: 1, message: "an image has no alt text" }]);
    expect(auditMarkdown(':::cards\n<img src="/a.png">\n:::')).toHaveLength(1);
    expect(auditMarkdown("![A queue](/u/a.png)")).toEqual([]);
  });

  it("asks a figure for a caption or a title, and takes a step's caption as one", () => {
    expect(auditMarkdown(`:::diagram\n${SVG("<rect/>")}\n:::`)[0].message).toContain("no caption");
    expect(auditMarkdown(`:::diagram\n${SVG("<title>A box</title><rect/>")}\n:::`)).toEqual([]);
    expect(auditMarkdown(`:::diagram-sequence\n:::step "First"\n${SVG("<rect/>")}\n:::\n:::`)).toEqual([]);
  });

  it("flags motion with no reduced-motion path and accepts it with one", () => {
    const moving = SVG('<circle><animate attributeName="r" values="1;2" dur="1s" repeatCount="indefinite"/></circle>');
    expect(auditMarkdown(`:::diagram "Pulse"\n${moving}\n:::`)).toEqual([{ rule: "motion", line: 1, message: "it animates with no prefers-reduced-motion path" }]);
    const guarded = SVG("<style>@keyframes p{to{opacity:0}} .x{animation:p 1s} @media (prefers-reduced-motion: reduce){.x{animation:none}}</style>");
    expect(auditMarkdown(`:::diagram "Pulse"\n${guarded}\n:::`)).toEqual([]);
  });

  it("flags a colour literal but not a theme variable, and ignores colours inside code fences", () => {
    expect(auditMarkdown(`:::diagram "Box"\n${SVG('<rect fill="#ff0000"/>')}\n:::`)[0].rule).toBe("colour");
    expect(auditMarkdown(`:::diagram "Box"\n${SVG('<rect style="color: rgb(1,2,3)"/>')}\n:::`)[0].rule).toBe("colour");
    expect(auditMarkdown('```html\n<rect fill="#ff0000"/>\n```')).toEqual([]);
  });

  it("reports the line of the block, not of the text before it", () => {
    expect(auditMarkdown("Intro.\n\n![](/a.png)")[0].line).toBe(3);
  });
});

describe("newFindings", () => {
  it("does not blame a proposal for a problem the text already had", () => {
    expect(newFindings("![](/a.png)", "Here is the picture.\n\n![](/a.png)")).toEqual([]);
  });

  it("counts a second copy of the same problem as new", () => {
    expect(newFindings("![](/a.png)", "![](/a.png)\n\n![](/b.png)")).toHaveLength(1);
  });
});
