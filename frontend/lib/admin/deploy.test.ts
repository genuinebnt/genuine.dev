import { describe, expect, it } from "vitest";
import { appendLog, controlsFor, durationLabel, resultLabel, type DeployOverview, type DeployRecord } from "./deploy";

const NO_TOKEN = { repository: "o/r", token_hint: null };
const WITH_TOKEN = { repository: "o/r", token_hint: "ghij" };

const without = (agent: DeployOverview["agent"], github: DeployOverview["github"]): DeployOverview => ({
  agent,
  github,
  build: null,
  state: null,
  upstream: null,
});

const ready = (over: Partial<NonNullable<DeployOverview["state"]>> = {}): DeployOverview => ({
  agent: { status: "ready" },
  github: NO_TOKEN,
  build: null,
  upstream: null,
  state: { head: "a".repeat(40), previous_release: "b".repeat(40), busy: false, current: null, history: [], auto: false, ...over },
});

describe("controlsFor", () => {
  it("allows deploy and rollback when the agent is idle and a previous release exists", () => {
    expect(controlsFor(ready())).toEqual({ canDeploy: true, canRollBack: true, route: "agent", reason: null });
  });

  it("turns everything off while a deploy runs and says so", () => {
    const controls = controlsFor(ready({ busy: true }));
    expect(controls.canDeploy || controls.canRollBack).toBe(false);
    expect(controls.reason).toMatch(/running/);
  });

  it("keeps deploy but not rollback when no earlier release is recorded", () => {
    expect(controlsFor(ready({ previous_release: null }))).toMatchObject({ canDeploy: true, canRollBack: false });
  });

  it("deploys through GitHub with a saved token when there is no agent", () => {
    expect(controlsFor(without({ status: "not_configured" }, WITH_TOKEN))).toMatchObject({ canDeploy: true, canRollBack: false, route: "github" });
    expect(controlsFor(without({ status: "unreachable", reason: "x" }, WITH_TOKEN))).toMatchObject({ canDeploy: true, route: "github" });
  });

  it("says what is missing when neither route exists", () => {
    expect(controlsFor(without({ status: "not_configured" }, NO_TOKEN)).reason).toMatch(/token/);
    expect(controlsFor(without({ status: "unreachable", reason: "x" }, NO_TOKEN)).reason).toMatch(/not answering/);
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
