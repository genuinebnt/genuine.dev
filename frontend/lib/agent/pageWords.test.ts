import { describe, expect, it } from "vitest";
import type { ReviewComment } from "../admin/authorTools";
import type { OwnerGuestbookNote } from "../guestbook";
import { guestbookContext, ideasContext, reviewContext } from "./pageWords";

const idea = (id: string, title: string) => ({ id, title, topic: null, target_date: null, note: "" });
const comment = (id: string, over: Partial<ReviewComment> = {}): ReviewComment => ({ id, anchor: "", body: `Body ${id}`, author: "Ann", from_owner: false, resolved: false, created_at: "", ...over });

describe("the ideas lane", () => {
  const ideas = [idea("a", "Queues"), idea("b", "Rings")];

  it("hands over the idea being edited, else the ticked ones, else all of them", () => {
    expect(ideasContext(ideas, ["a"], "b")).toMatchObject({ label: "Idea: Rings" });
    expect(ideasContext(ideas, ["a"], null)?.text).toContain("Queues");
    expect(ideasContext(ideas, ["a"], null)?.text).not.toContain("Rings");
    expect(ideasContext(ideas, [], null)).toMatchObject({ label: "2 ideas waiting" });
    expect(ideasContext([], [], null)).toBeNull();
  });
});

describe("review comments", () => {
  it("are the reviewers' words, so they count as from outside; the owner's replies and what is resolved stay out", () => {
    const context = reviewContext("queues", "Queues", [comment("1"), comment("2", { resolved: true }), comment("3", { from_owner: true })]);
    expect(context).toMatchObject({ label: "1 open review comment", outside: true });
    expect(context?.text).toContain("Body 1");
    expect(context?.text).not.toMatch(/Body [23]/);
  });

  it("hand over nothing while only the owner has written", () => {
    expect(reviewContext("queues", "Queues", [comment("3", { from_owner: true })])).toBeNull();
  });
});

describe("the guestbook", () => {
  it("never hands over an email address", () => {
    const note = { id: "n", name: "Sam", date: "2026-12-24", body: "Hello", approved: false, email: "sam@example.com" } as OwnerGuestbookNote;
    const context = guestbookContext([note]);
    expect(context).toMatchObject({ label: "1 note waiting", outside: true });
    expect(context?.text).not.toContain("example.com");
  });
});
