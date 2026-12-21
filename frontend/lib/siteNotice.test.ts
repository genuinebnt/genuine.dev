import { describe, expect, it } from "vitest";
import { dismissalKey, endToField, fieldToEnd, isShowing } from "./siteNotice";

const notice = { message: "Moving servers tonight", tone: "info" as const, ends_at: "2026-12-21T17:30:00.000Z" };

describe("the site notice bar", () => {
  it("stays until its end moment and not a second after", () => {
    const end = Date.parse(notice.ends_at);
    expect(isShowing(notice, end - 1)).toBe(true);
    expect(isShowing(notice, end)).toBe(false);
  });

  it("with no end it keeps showing", () => {
    expect(isShowing({ ...notice, ends_at: null }, Date.now() + 1e12)).toBe(true);
  });

  it("is shown again to a reader who closed the old wording", () => {
    expect(dismissalKey(notice)).not.toBe(dismissalKey({ ...notice, message: "Moved" }));
    expect(dismissalKey(notice)).toBe(dismissalKey({ ...notice }));
  });

  it("round-trips the end moment through a datetime-local field", () => {
    expect(fieldToEnd(endToField(notice.ends_at))).toBe(notice.ends_at);
    expect(fieldToEnd("")).toBeNull();
    expect(endToField(null)).toBe("");
  });
});
