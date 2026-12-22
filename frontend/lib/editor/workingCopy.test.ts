import { describe, expect, it } from "vitest";
import { describePending, pendingOnOpen } from "./workingCopy";

describe("pendingOnOpen", () => {
  it("is not pending when the post opened as the live text", () => {
    expect(pendingOnOpen(undefined)).toBeNull();
  });

  it("is pending since the copy's last autosave when a copy was laid over the post", () => {
    expect(pendingOnOpen("2026-12-22T12:04:00Z")).toEqual({ at: Date.parse("2026-12-22T12:04:00Z") });
  });
});

describe("describePending", () => {
  it("says when the pending text was last kept", () => {
    const at = Date.parse("2026-12-22T12:04:00Z");
    expect(describePending({ at }, at + 12_000)).toBe("Pending changes · autosaved 12 s ago");
  });
});
