import { describe, expect, it } from "vitest";
import { appendLog, controlsFor, durationLabel, resultLabel, type DeployOverview, type DeployRecord } from "./deploy";

const ready = (over: Partial<NonNullable<DeployOverview["state"]>> = {}): DeployOverview => ({
  agent: { status: "ready" },
  github_repository: null,
  upstream: null,
  state: { head: "a".repeat(40), previous_release: "b".repeat(40), busy: false, current: null, history: [], ...over },
});

describe("controlsFor", () => {
  it("allows deploy and rollback when the agent is idle and a previous release exists", () => {
    expect(controlsFor(ready())).toEqual({ canDeploy: true, canRollBack: true, reason: null });
  });

  it("turns everything off while a deploy runs and says so", () => {
    const controls = controlsFor(ready({ busy: true }));
    expect(controls.canDeploy || controls.canRollBack).toBe(false);
    expect(controls.reason).toMatch(/running/);
  });

  it("keeps deploy but not rollback when no earlier release is recorded", () => {
    expect(controlsFor(ready({ previous_release: null }))).toMatchObject({ canDeploy: true, canRollBack: false });
  });

  it("explains an unreachable or missing agent instead of leaving dead buttons", () => {
    const base = { github_repository: null, state: null, upstream: null };
    expect(controlsFor({ ...base, agent: { status: "unreachable", reason: "x" } }).reason).toMatch(/not answering/);
    expect(controlsFor({ ...base, agent: { status: "not_configured" } }).reason).toMatch(/not set up/);
  });
});

describe("durationLabel", () => {
  const start = "2026-11-02T10:00:00Z";
  it("counts seconds under a minute and minutes after", () => {
    expect(durationLabel(start, "2026-11-02T10:00:48Z", new Date())).toBe("48 s");
    expect(durationLabel(start, "2026-11-02T10:01:31Z", new Date())).toBe("1 m 31 s");
  });
  it("measures a running deploy against now", () => {
    expect(durationLabel(start, null, new Date("2026-11-02T10:03:05Z"))).toBe("3 m 05 s");
  });
});

describe("resultLabel", () => {
  it("calls a finished rollback 'Rolled back' rather than 'Live'", () => {
    const record = { action: "rollback", status: "succeeded" } as DeployRecord;
    expect(resultLabel(record)).toBe("Rolled back");
    expect(resultLabel({ ...record, action: "deploy" })).toBe("Live");
  });
});

describe("appendLog", () => {
  it("holds back a line that has not ended yet", () => {
    const first = appendLog([], "", "one\ntw");
    expect(first).toEqual({ lines: ["one"], tail: "tw" });
    expect(appendLog(first.lines, first.tail, "o\nthree\n")).toEqual({ lines: ["one", "two", "three"], tail: "" });
  });
});
