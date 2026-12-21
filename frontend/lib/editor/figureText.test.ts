import { describe, expect, it } from "vitest";
import { captionedOpening, cleanCaption, figureWords } from "./figureText";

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
