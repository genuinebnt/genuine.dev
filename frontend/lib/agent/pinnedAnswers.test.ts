import { describe, expect, it } from "vitest";
import { pinnedMeta, type PinnedAnswer } from "./pinnedAnswers";

const card = (over: Partial<PinnedAnswer>): PinnedAnswer => ({ run_id: "r", thread_id: "t", prompt: "Which links are broken?", answer: "None.", answered_at: "2026-12-24T10:00:00Z", asking: false, paused: false, problem: null, ...over });

describe("pinnedMeta", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");

  it("says how old the answer is", () => {
    expect(pinnedMeta(card({}), now)).toBe("answered 2 h ago");
  });

  it("says it is being asked again, and that the answer shown is the older one when that failed", () => {
    expect(pinnedMeta(card({ asking: true }), now)).toBe("being asked again");
    expect(pinnedMeta(card({ asking: true, paused: true }), now)).toBe("waits, the conversation is paused");
    expect(pinnedMeta(card({ problem: "No model is chosen." }), now)).toBe("answer from 2 h ago");
  });
});
