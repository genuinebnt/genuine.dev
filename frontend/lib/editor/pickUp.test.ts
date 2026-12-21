import { describe, expect, it } from "vitest";
import { headingAt, notesToSelf, pickUp } from "./pickUp";
import { h, p, testDoc, text } from "./testing";

const now = Date.parse("2026-12-21T12:00:00Z");

describe("pick up where I left off", () => {
  it("welcomes a draft back after a day or more, never one touched today or an empty one", () => {
    const base = { now, markdown: "Some words.", caretHeading: "Cause", missing: [] };
    expect(pickUp({ ...base, updatedAt: "2026-12-18T12:00:00Z" })).toMatchObject({ ago: "3 days ago", where: "Cause" });
    expect(pickUp({ ...base, updatedAt: "2026-12-20T11:00:00Z" })?.ago).toBe("yesterday");
    expect(pickUp({ ...base, updatedAt: "2026-12-21T09:00:00Z" })).toBeNull();
    expect(pickUp({ ...base, markdown: "  ", updatedAt: "2026-12-01T00:00:00Z" })).toBeNull();
  });

  it("lists the notes to self outside code fences, as written after TODO", () => {
    const md = "TODO: you check the epoch number\n- TODO add the fix PR link\n```\nTODO not a note\n```\nA TODO in the middle is prose.";
    expect(notesToSelf(md)).toEqual(["check the epoch number", "add the fix PR link"]);
  });

  it("names the heading the cursor was under", () => {
    const doc = testDoc([h(2, "Alert"), p(text("one")), h(2, "Cause"), p(text("two")), p(text("three"))]);
    const second = doc.child(0).nodeSize + doc.child(1).nodeSize + doc.child(2).nodeSize + 2;
    expect(headingAt(doc, second)).toBe("Cause");
    expect(headingAt(doc, 0)).toBeNull();
  });
});
