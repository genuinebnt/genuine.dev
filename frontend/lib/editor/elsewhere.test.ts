import { describe, expect, it } from "vitest";
import { ApiRequestError, editedElsewhere } from "../admin/client";
import { elsewhereSentence, isSavedElsewhere } from "./elsewhere";

describe("same post open somewhere else", () => {
  it("says how long ago the other device saved", () => {
    const savedAt = 1_766_000_000;
    expect(elsewhereSentence({ version: "1", savedAt }, (savedAt + 120) * 1000)).toBe("Edited on another device 2 min ago.");
  });

  it("says it was the assistant, and that nothing was overwritten, when the editor could not merge its edit", () => {
    const savedAt = 1_766_000_000;
    expect(elsewhereSentence({ version: "1", savedAt, by: "the assistant" }, (savedAt + 120) * 1000)).toBe(
      "You and the assistant changed the same paragraph (2 min ago). Nothing was overwritten.",
    );
  });

  it("flags a server version the editor did not load or save itself", () => {
    expect(isSavedElsewhere("100", "100")).toBe(false);
    expect(isSavedElsewhere("100", "250")).toBe(true);
  });

  it("holds no version for a document that was never saved, so nothing is elsewhere", () => {
    expect(isSavedElsewhere(null, "250")).toBe(false);
  });

  it("reads the server's refusal of a stale save", () => {
    const refusal = new ApiRequestError("412", 412, "saved elsewhere", { code: "edited_elsewhere", version: "250", saved_at: 1_766_000_000 });
    expect(editedElsewhere(refusal)).toEqual({ version: "250", savedAt: 1_766_000_000 });
  });

  it("does not mistake another failure for an edit elsewhere", () => {
    expect(editedElsewhere(new ApiRequestError("500", 500))).toBeNull();
    expect(editedElsewhere(new ApiRequestError("412", 412, null, { code: "other" }))).toBeNull();
    expect(editedElsewhere(new Error("offline"))).toBeNull();
  });
});
