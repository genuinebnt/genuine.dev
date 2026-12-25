import { describe, expect, it } from "vitest";
import { replyLine, replyTo } from "./reply";

describe("replying to an answer", () => {
  it("has nothing to reply to when only space was selected", () => {
    expect(replyTo("r1", " \n ")).toBeNull();
    expect(replyTo("r1", " the queue\n")).toEqual({ run: "r1", quote: "the queue" });
  });

  it("is said on one line, by how the answer starts when all of it is meant", () => {
    const turns = [{ role: "bot", view: { runId: "r1", text: "## Three things\n\nA reader will ask." } }];
    expect(replyLine({ run: "r1", quote: "the queue\n is  full" }, turns)).toBe("the queue is full");
    expect(replyLine({ run: "r1", quote: null }, turns)).toContain("Three things");
    expect(replyLine({ run: "gone", quote: null }, turns)).toBe("An earlier answer");
  });
});
