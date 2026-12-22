import { describe, expect, it } from "vitest";
import { captionedOpening, cleanCaption, figureWords, withReducedMotion } from "./figureText";

describe("figureWords", () => {
  it("reads the labels and the title once each, in order", () => {
    const svg = '<svg><title id="t">Queue</title><g><text x="1">Producer</text></g><text>Consumer</text><text>Producer</text></svg>';
    expect(figureWords(svg)).toBe("Queue · Producer · Consumer");
  });
});

describe("cleanCaption", () => {
  it("makes one plain line with no quotes", () => {
    expect(cleanCaption('"A producer feeds a queue"\n\nHope that helps')).toBe("A producer feeds a queue");
    expect(cleanCaption('He said “stop” twice')).toBe("He said 'stop' twice");
  });
  it("cuts a long answer at a word", () => {
    expect(cleanCaption("word ".repeat(60)).length).toBeLessThanOrEqual(140);
  });
});

describe("captionedOpening", () => {
  it("puts the caption at the end of the opening line and leaves the rest alone", () => {
    expect(captionedOpening(":::diagram\n<svg/>\n:::", "A figure")).toBe(':::diagram "A figure"\n<svg/>\n:::');
    expect(captionedOpening(":::diagram wide\n<svg/>\n:::", "A figure")).toBe(':::diagram wide "A figure"\n<svg/>\n:::');
  });
  it("gives nothing for an empty caption or a block that is not a directive", () => {
    expect(captionedOpening(":::diagram\n<svg/>\n:::", "  ")).toBeNull();
    expect(captionedOpening("<svg/>", "A figure")).toBeNull();
  });
});

describe("withReducedMotion", () => {
  const animated = ':::svg\n<svg viewBox="0 0 10 10"><style>@keyframes p { to { opacity: 0 } } rect { animation: p 1s }</style><rect/></svg>\n:::';

  it("stops a drawing's CSS animation for a reader who asked for less motion, scoped to that drawing", () => {
    const still = withReducedMotion(animated, "7") ?? "";
    expect(still).toContain('<svg id="still-7-1" viewBox="0 0 10 10">');
    expect(still).toContain("@media (prefers-reduced-motion: reduce) { #still-7-1, #still-7-1 * { animation: none !important;");
    expect(still.startsWith(":::svg\n")).toBe(true);
  });

  it("keeps the drawing's own id", () => {
    expect(withReducedMotion(animated.replace("<svg ", '<svg id="queue" '), "7")).toContain("#queue, #queue *");
  });

  it("offers nothing when no rule could stop it: SMIL, no animation, or already handled", () => {
    expect(withReducedMotion("<svg><rect><animate attributeName='x' dur='1s'/></rect></svg>", "1")).toBeNull();
    expect(withReducedMotion("<svg><rect/></svg>", "1")).toBeNull();
    expect(withReducedMotion("<svg><style>@media (prefers-reduced-motion: reduce) {} rect { animation: p 1s }</style></svg>", "1")).toBeNull();
  });
});
