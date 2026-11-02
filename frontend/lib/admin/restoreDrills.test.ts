import { describe, expect, it } from "vitest";
import { alertTone, drillOutcome, hasOpenDrill, newestFinished, type DrillRun } from "./restoreDrills";

const drill = (overrides: Partial<DrillRun>): DrillRun => ({
  id: "1",
  source: "content",
  trigger: "schedule",
  state: "done",
  requested_at: "2026-11-01T04:00:00Z",
  started_at: "2026-11-01T04:00:00Z",
  finished_at: "2026-11-01T04:01:00Z",
  ok: true,
  backup_ref: null,
  backup_taken_at: null,
  checks: [],
  diff: [],
  error: null,
  ...overrides,
});

describe("restore drill helpers", () => {
  it("polls while any drill is queued or running, and stops once all are done", () => {
    expect(hasOpenDrill([drill({}), drill({ state: "queued", ok: null })])).toBe(true);
    expect(hasOpenDrill([drill({}), drill({ ok: false })])).toBe(false);
  });

  it("shows a source's newest finished drill, not one still running", () => {
    const running = drill({ id: "3", state: "running", ok: null });
    const passed = drill({ id: "2" });
    expect(newestFinished([running, passed, drill({ id: "1", ok: false })], "content")?.id).toBe("2");
    expect(newestFinished([running], "dump")).toBeUndefined();
  });

  it("words an open drill by its state and a finished one by its outcome", () => {
    expect(drillOutcome(drill({ state: "queued", ok: null })).label).toBe("queued");
    expect(drillOutcome(drill({ ok: false }))).toEqual({ label: "failed", tone: "bad" });
  });

  it("treats a drill that never ran as unproven, not as an alarm", () => {
    expect(alertTone("never_proven")).toBe("none");
    expect(alertTone("stale_backup")).toBe("bad");
  });
});
