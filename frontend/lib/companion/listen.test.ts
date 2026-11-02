import { describe, expect, it } from "vitest";
import { chunkForSpeech } from "./listen";

describe("chunkForSpeech", () => {
  it("groups sentences into pieces a speech engine will not cut off", () => {
    const sentence = "This is one sentence of ordinary length for a blog post. ";
    const chunks = chunkForSpeech(sentence.repeat(12));
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 280)).toBe(true);
  });

  it("splits a run-on with no full stop rather than passing it whole", () => {
    expect(chunkForSpeech("word ".repeat(300)).every((chunk) => chunk.length <= 500)).toBe(true);
  });

  it("returns nothing for blank text", () => {
    expect(chunkForSpeech("  \n ")).toEqual([]);
  });
});
