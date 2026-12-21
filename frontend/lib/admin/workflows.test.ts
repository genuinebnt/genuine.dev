import { describe, expect, it } from "vitest";
import {
  KINDS_AT,
  STEP_KINDS,
  aboutWords,
  conditionsOf,
  freshId,
  minutesWords,
  newStep,
  offeredBy,
  predicateFrom,
  predicateIsFlat,
  stepIds,
  type CheckView,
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

  describe("the step editor's rules", () => {
    const checks: CheckView[] = [
      { name: "drafts.stale", facts: ["count", "oldest_days"], args: [{ name: "days", default: 14 }], lists_items: true },
      { name: "insights.open", facts: ["count"], args: [], lists_items: false },
    ];

    it("gives a new step an id nothing inside any branch, map or retry already uses", () => {
      const steps: WorkflowStep[] = [
        { kind: "retry", id: "step-1", attempts: 2, backoff_seconds: 20, body: { kind: "agent", id: "step-2", agent: null, prompt: "x" } },
      ];
      expect(stepIds(steps)).toEqual(["step-1", "step-2"]);
      expect(freshId(steps)).toBe("step-3");
    });

    it("offers a later step the facts of the checks before it, a retried check included, and the lists only of those that find one", () => {
      const steps: WorkflowStep[] = [
        { kind: "check", id: "stale", check: "drafts.stale" },
        { kind: "retry", id: "again", attempts: 2, backoff_seconds: 5, body: { kind: "check", id: "open", check: "insights.open" } },
        { kind: "agent", id: "ask", prompt: "x" },
      ];

      expect(offeredBy(steps, 0, checks)).toEqual({ facts: [], lists: [] });
      expect(offeredBy(steps, 3, checks)).toEqual({ facts: ["stale.count", "stale.oldest_days", "open.count"], lists: ["stale"] });
    });

    it("starts each kind of step in a form the server would accept after one edit", () => {
      for (const kind of STEP_KINDS.map((k) => k.value)) {
        const step = newStep(kind, [], checks);
        expect(step.kind).toBe(kind);
        expect(step.id).toMatch(/^step-\d+$/);
      }
      const map = newStep("map", [], checks);
      expect(map.kind === "map" && map.body.id).not.toBe(map.id);
    });

    it("allows inside a branch, a map and a retry only the kinds the server allows there", () => {
      expect(KINDS_AT.arm).not.toContain("branch");
      expect(KINDS_AT.map).toEqual(["agent", "notify", "prepare"]);
      expect(KINDS_AT.retry).toEqual(["agent", "check"]);
      expect(KINDS_AT.top).toHaveLength(8);
    });

    it("reads a question as rows and writes the rows back, one row as a plain comparison", () => {
      const a = { kind: "compare", fact: "stale.count", op: "gt", value: 0 } as const;
      const b = { kind: "compare", fact: "open.count", op: "lt", value: 5 } as const;

      expect(conditionsOf(a)).toEqual({ joiner: "all", rows: [a] });
      expect(conditionsOf({ kind: "any", of: [a, b] })).toEqual({ joiner: "any", rows: [a, b] });
      expect(predicateFrom("all", [a])).toEqual(a);
      expect(predicateFrom("any", [a, b])).toEqual({ kind: "any", of: [a, b] });
      expect(predicateIsFlat({ kind: "all", of: [a, { kind: "any", of: [a, b] }] })).toBe(false);
    });

    it("says a wait in the largest whole unit", () => {
      expect(minutesWords(90)).toBe("90 min");
      expect(minutesWords(120)).toBe("2 h");
      expect(minutesWords(1440)).toBe("1 day");
      expect(minutesWords(2880)).toBe("2 days");
    });
  });
});
