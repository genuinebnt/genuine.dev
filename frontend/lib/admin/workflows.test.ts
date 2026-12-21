import { describe, expect, it } from "vitest";
import { blankWorkflow, costWords, dollarsToMicros, microsToDollars, nameFrom, nextStepId, slotWords, triggerWords } from "./workflows";

describe("workflows", () => {
  it("names a trigger in the words a card shows", () => {
    expect(triggerWords({ kind: "manual" })).toBe("When you press Run");
    expect(triggerWords({ kind: "schedule", rule: "0 8 * * mon", zone: "Asia/Kolkata" })).toBe("Mondays 08:00 · Asia/Kolkata");
    expect(triggerWords({ kind: "schedule", rule: "5 4 * * *", zone: "UTC" })).toBe("5 4 * * * · UTC");
    expect(triggerWords({ kind: "event", events: ["post.published", "comment.created"] })).toBe("A post is published or A comment arrives");
  });

  it("makes names the server accepts from what was typed", () => {
    expect(nameFrom("  Weekly Review!  ")).toBe("weekly-review");
    expect(nameFrom("a".repeat(80))).toHaveLength(48);
    expect(nameFrom("???")).toBe("");
  });

  it("picks a step id that is not taken", () => {
    const steps = blankWorkflow().steps;
    expect(nextStepId(steps)).toBe("step-2");
    expect(nextStepId([...steps, { kind: "notify", id: "step-2", title: "t", body: "b" }])).toBe("step-3");
  });

  it("turns dollars into the server's millionths and back, and an empty field into no limit", () => {
    expect(dollarsToMicros("0.40")).toBe(400_000);
    expect(dollarsToMicros("")).toBeNull();
    expect(dollarsToMicros("-1")).toBeNull();
    expect(microsToDollars(400_000)).toBe("0.4");
    expect(microsToDollars(null)).toBe("");
  });

  it("shows a run's cost in cents and a free one as a dash", () => {
    expect(costWords(38_000)).toBe("3.8 ¢");
    expect(costWords(0)).toBe("—");
    expect(slotWords("missed")).toBe("Missed");
  });
});
