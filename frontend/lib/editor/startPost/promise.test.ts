import { describe, expect, it } from "vitest";
import { summaryFromPromise, tldrPromiseNote } from "./promise";

describe("seeding the summary from the promise", () => {
  it("turns the promise into a sentence in the author's own words", () => {
    expect(summaryFromPromise("spot the failure early and fix it.")).toBe("After this post, the reader can spot the failure early and fix it.");
  });

  it("offers nothing for an empty promise or one that would not fit the summary", () => {
    expect(summaryFromPromise("  ")).toBeNull();
    expect(summaryFromPromise("x".repeat(150))).toBeNull();
  });

  it("tells the TL;DR writer the promise only when there is one", () => {
    expect(tldrPromiseNote("")).toBe("");
    expect(tldrPromiseNote("run it")).toContain('"run it"');
  });
});
