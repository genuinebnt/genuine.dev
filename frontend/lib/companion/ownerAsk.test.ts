import { describe, expect, it } from "vitest";
import { ownerQuestion } from "./ownerAsk";

describe("ownerQuestion", () => {
  it("asks about the post that is open, without offering changes", () => {
    const asked = ownerQuestion({ slug: "lock-free-queue", task: "ask", question: " Why hazard pointers? " });
    expect(asked).toMatchObject({ prompt: "Why hazard pointers?", open: { document: "lock-free-queue" }, mode: "ask", context: { outside: false } });
    expect(asked.context?.text).toContain("lock-free-queue");
  });

  it("hands a picked passage over whole and as words from outside, and shows a short one as the question", () => {
    const passage = "a".repeat(900);
    const asked = ownerQuestion({ slug: "p", task: "explain", selection: passage });
    expect(asked.prompt.length).toBeLessThan(400);
    expect(asked.context?.outside).toBe(true);
    expect(asked.context?.text).toContain(passage);
  });

  it("asks for a path over the whole site with no page open", () => {
    const asked = ownerQuestion({ task: "path", question: "Writing fast Rust" });
    expect(asked).toMatchObject({ prompt: "Make me a reading path: Writing fast Rust", open: undefined });
  });
});
