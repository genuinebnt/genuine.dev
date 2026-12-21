import { describe, expect, it } from "vitest";
import { buildVoiceSample } from "./voice";
import { driftInDoc } from "./voiceDrift";
import { h, p, testDoc, text } from "./testing";

const sentence = (count: number) => `${Array.from({ length: count }, (_, index) => ["queue", "holds", "items"][index % 3]).join(" ")}.`;
const paragraph = (lengths: number[]) => lengths.map(sentence).join(" ");

const sample = buildVoiceSample(
  Object.fromEntries(Array.from({ length: 4 }, (_, index) => [`p${index}`, Array.from({ length: 6 }, () => paragraph([16, 18, 17]))])),
  "now",
)!;

describe("driftInDoc", () => {
  it("names the drifting paragraph by its number among the prose and finds its block", () => {
    const doc = testDoc([h(2, "A heading"), p(text(paragraph([17, 16, 18]))), p(text(paragraph([40, 45, 38])))]);
    const drift = driftInDoc(doc, sample);
    expect(drift).toHaveLength(1);
    expect(drift[0].paragraph).toBe(3);
    expect(doc.textBetween(drift[0].from, drift[0].to)).toContain("queue holds items");
    expect(doc.nodeAt(drift[0].from)?.type.name).toBe("paragraph");
  });

  it("does not measure a code block, whatever its sentences look like", () => {
    const doc = testDoc([p(text(paragraph([17, 16, 18]))), { type: "codeBlock", content: [text(paragraph([60, 60, 60]))] }]);
    expect(driftInDoc(doc, sample)).toEqual([]);
  });
});
