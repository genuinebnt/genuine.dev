import { describe, expect, it } from "vitest";
import { purposesOf, storedPurposes, withPurposes, withStoredPurposes } from "./purposes";
import { compareMaterial, readComparison } from "./purposeCheck";
import { h, p, testDoc, testSchema, text } from "./testing";

const titled = (level: number, title: string, purpose: string | null) => ({ ...h(level, title), attrs: { level, purpose } });
const draft = testDoc([p(text("Intro.")), titled(2, "Why", "Show where a lock hurts."), p(text("Locks wait.")), titled(2, "The queue", "Explain the dummy node first."), { type: "codeBlock", attrs: { language: "rust" }, content: [text("let x = 1;")] }, titled(2, "Notes", null), p(text("The address is reused."))]);
const read = (json: ReturnType<typeof withPurposes>) => purposesOf(testSchema.nodeFromJSON(json));

describe("purpose lines", () => {
  it("are stored beside the draft and put back on the same headings", () => {
    const metadata = withStoredPurposes({ topic: "rust" }, draft);
    const fresh = { type: "doc", content: [h(2, "The queue"), h(2, "Why"), h(2, "Notes")] };
    expect(metadata).toMatchObject({ topic: "rust" });
    expect(read(withPurposes(fresh, storedPurposes(metadata)))).toEqual([{ heading: "The queue", line: "Explain the dummy node first." }, { heading: "Why", line: "Show where a lock hurts." }]);
  });

  it("leave no key behind when there are none", () => {
    expect(withStoredPurposes({ purposes: [{ heading: "Why", line: "x" }] }, testDoc([h(2, "Why")]))).toEqual({});
  });

  it("go to the first of two headings that read the same", () => {
    const twice = { type: "doc", content: [h(2, "Example"), h(2, "Example")] };
    expect(purposesOf(testSchema.nodeFromJSON(withPurposes(twice, [{ heading: "Example", line: "First." }]))).length).toBe(1);
  });

  it("stay with a heading that was renamed as Markdown, and are not given to another when one was removed", () => {
    const renamed = { type: "doc", content: [h(2, "Why not a mutex"), h(2, "The queue"), h(2, "Notes")] };
    expect(read(withPurposes(renamed, purposesOf(draft), draft))[0]).toEqual({ heading: "Why not a mutex", line: "Show where a lock hurts." });
    const removed = { type: "doc", content: [h(2, "The queue"), h(2, "Something else")] };
    expect(read(withPurposes(removed, purposesOf(draft), draft))).toEqual([{ heading: "The queue", line: "Explain the dummy node first." }]);
  });
});

describe("comparing with the draft", () => {
  const promise = "build a queue and say why it is safe.";
  const answer = (value: unknown) => `Here it is:\n${JSON.stringify(value)}`;

  it("sends each section's blocks with their numbers", () => {
    expect(JSON.parse(compareMaterial(draft, promise)).sections[1]).toEqual({ id: 2, heading: "The queue", purpose: "Explain the dummy node first.", text: "[5] (code) let x = 1;\n" });
  });

  it("marks lines, suggests a missing one, and shows the part of the promise that is not kept", () => {
    const report = readComparison(answer({ sections: [{ id: 1, met: true }, { id: 2, met: false, why: "The code comes first", at: 5 }, { id: 3, suggest: "Show how an address is reused." }], promise: { met: false, part: "and say why it is safe", why: "No section says why it is safe." } }), draft, promise);
    expect(report?.lines.get("Show where a lock hurts.")).toEqual({ met: true });
    expect(report?.lines.get("Explain the dummy node first.")).toEqual({ met: false, why: "The code comes first", at: 5 });
    expect(report?.suggested.get("Notes")).toBe("Show how an address is reused.");
    expect(report?.promise).toEqual({ text: promise, met: false, part: "and say why it is safe", why: "No section says why it is safe." });
  });

  it("goes by the block numbers when the verdict on an order contradicts them", () => {
    const verdict = (order: number[]) => readComparison(answer({ sections: [{ id: 2, met: false, why: "The code comes first", at: 5, order }] }), draft, "")?.lines;
    expect([...(verdict([4, 5])?.values() ?? [])]).toEqual([{ met: true }]);
    expect([...(verdict([5, 4])?.values() ?? [])][0]?.met).toBe(false);
  });

  it("drops what the answer cannot back: a verdict without a reason, a block outside the section, words the promise does not have", () => {
    const report = readComparison(answer({ sections: [{ id: 1, met: false }, { id: 2, met: false, why: "Too late", at: 2 }, { id: 9, met: true }], promise: { met: false, part: "teach Rust", why: "It is missing." } }), draft, promise);
    expect([...report!.lines]).toEqual([["Explain the dummy node first.", { met: false, why: "Too late", at: null }]]);
    expect(report?.promise?.part).toBeNull();
    expect(readComparison("I could not do that.", draft, promise)).toBeNull();
  });
});
