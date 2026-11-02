import { describe, expect, it } from "vitest";
import { summariseBackups } from "./backups";
import type { BackupRun } from "./client";

const now = new Date("2026-11-02T12:00:00Z");
const run = (overrides: Partial<BackupRun>): BackupRun => ({
  id: "1",
  kind: "nightly",
  started_at: "2026-11-02T03:00:00Z",
  finished_at: "2026-11-02T03:01:00Z",
  bytes: 1,
  ok: true,
  error: null,
  restore_checked_at: null,
  restore_ok: null,
  restore_error: null,
  ...overrides,
});

describe("summariseBackups", () => {
  it("says so when nothing has been reported", () => {
    expect(summariseBackups([], now).tone).toBe("none");
  });

  it("warns when the newest dump failed", () => {
    expect(summariseBackups([run({ ok: false })], now).tone).toBe("warn");
  });

  it("warns when the newest restore check failed even though a newer dump is unchecked", () => {
    const runs = [run({ id: "2" }), run({ id: "1", restore_ok: false, restore_checked_at: "2026-11-01T04:00:00Z" })];
    expect(summariseBackups(runs, now).text).toContain("restore check failed");
  });

  it("reports a proven restore as ok", () => {
    const runs = [run({ restore_ok: true, restore_checked_at: "2026-11-02T03:05:00Z" })];
    expect(summariseBackups(runs, now).tone).toBe("ok");
  });
});
