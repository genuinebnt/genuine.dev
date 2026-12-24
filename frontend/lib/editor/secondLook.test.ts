import { describe, expect, it, vi } from "vitest";
import { lookAt, lookBeside, lookBesideWritten } from "./secondLook";

const said = (answer: string) => lookAt(async () => answer, "text");

describe("lookAt", () => {
  it("tells a drawing with nothing wrong from an answer that cannot be read", async () => {
    expect(await said('{"problems": []}')).toEqual([]);
    expect(await said("Looks great!")).toBeNull();
    expect(await said('{"problems": "none"}')).toBeNull();
  });

  it("keeps only sentences, and not more than fit back into a question", async () => {
    const found = await said(JSON.stringify({ problems: ["The arrow points at the API.", "", 4, "x".repeat(900), "b", "c", "d", "e"] }));
    expect(found?.[0]).toBe("The arrow points at the API.");
    expect(found?.every((problem) => problem.length <= 200)).toBe(true);
    expect(found).toHaveLength(5);
  });
});

describe("lookBeside", () => {
  it("counts only what the drawing says otherwise than the photo, not how it is laid out", async () => {
    const problems = [{ kind: "reversed", what: "The arrow from the queue points at the API." }, { kind: "look", what: "The arrow is curved in the photo." }, { what: "No kind." }, null];
    expect(await lookBeside(async () => JSON.stringify({ problems }))).toEqual(["The arrow from the queue points at the API."]);
  });
});

describe("lookBesideWritten", () => {
  it("shows the model the block as it is written, and which part of the photo it is", async () => {
    const ask = vi.fn().mockResolvedValue('{"problems": [{"kind": "misread", "what": "RwLock is 14, not 41."}]}');
    expect(await lookBesideWritten(ask, ":::chart \"Wait\"\n:::", "This is only number 2.")).toEqual(["RwLock is 14, not 41."]);
    expect(ask).toHaveBeenCalledWith(expect.stringContaining("This is only number 2."), ":::chart \"Wait\"\n:::");
  });
});
