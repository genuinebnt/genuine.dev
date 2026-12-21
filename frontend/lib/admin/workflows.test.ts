import { describe, expect, it } from "vitest";
import {
  aboutWords,
  blankWorkflow,
  costWords,
  dollarsToMicros,
  freeName,
  isEditable,
  microsToDollars,
  nameFrom,
  nextStepId,
  slotWords,
  startFrom,
  stepSummary,
  triggerWords,
  type Workflow,
  type WorkflowStep,
} from "./workflows";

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

describe("starters and steps the editor only shows", () => {
  const weekly: Workflow = {
    name: "weekly-review",
    description: "d",
    trigger: { kind: "schedule", rule: "0 8 * * mon", zone: "UTC" },
    steps: [{ kind: "agent", id: "a", prompt: "p" }],
    missed: "run_once",
    overlap: "skip",
    limits: {},
  };
  const starter = { key: "weekly-review", title: "Weekly review", summary: "s", workflow: weekly };

  it("copies a starter under a free name on the owner's clock without touching the starter", () => {
    const copy = startFrom(starter, "Asia/Kolkata", ["weekly-review", "weekly-review-2"]);

    expect(copy.name).toBe("weekly-review-3");
    expect(copy.trigger).toEqual({ kind: "schedule", rule: "0 8 * * mon", zone: "Asia/Kolkata" });
    expect(starter.workflow.trigger).toEqual({ kind: "schedule", rule: "0 8 * * mon", zone: "UTC" });
    expect(freeName("fresh", ["other"])).toBe("fresh");
  });

  it("names the new triggers and summarises steps that have no fields", () => {
    expect(triggerWords({ kind: "idle", days: 14 })).toBe("A draft untouched for 14 days");
    expect(triggerWords({ kind: "idle", days: 1 })).toBe("A draft untouched for 1 day");
    expect(triggerWords({ kind: "chained", after: "first" })).toBe("When first finishes");
    const branch: WorkflowStep = {
      kind: "branch",
      id: "b",
      when: { kind: "compare", fact: "latest.count", op: "gte", value: 1 },
      then: [{ kind: "agent", id: "a", prompt: "p" }],
      otherwise: [],
    };
    expect(stepSummary(branch)).toBe("If latest.count ≥ 1: 1 step, otherwise 0");
    expect(stepSummary({ kind: "wait", id: "w", minutes: 120 })).toBe("Wait 2 h");
    expect(stepSummary({ kind: "prepare", id: "p", dialog: "schedule", document: { from: "event" } })).toBe("Prepare the schedule dialog for you to press");
    expect(isEditable(branch)).toBe(false);
  });

  it("says a cost in cents the way the board does", () => {
    expect(aboutWords(40_000)).toBe("about 4 ¢");
    expect(aboutWords(3_000)).toBe("under 1 ¢");
    expect(aboutWords(0)).toBe("nothing");
  });
});
