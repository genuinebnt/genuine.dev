import { describe, expect, it } from "vitest";
import type { WorkflowItem } from "../admin/workflows";
import { workflowCommands } from "./workflowCommands";

function routine(name: string, enabled: boolean): WorkflowItem {
  return {
    name,
    enabled,
    version: 1,
    hash: "",
    workflow: { name, description: `${name} does things`, trigger: { kind: "manual" }, steps: [], missed: "run_once", overlap: "skip", limits: { cost_micros_per_run: null, cost_micros_per_month: null } },
    consecutive_failures: 0,
    disabled_reason: null,
    next: [],
    recent: [],
    inbound: null,
  };
}

describe("workflowCommands", () => {
  const items = [routine("weekly-digest", true), routine("stale-drafts", false)];

  it("offers the routines the words name, switched off ones too, each starting its own", () => {
    const started: string[] = [];
    const rows = workflowCommands("stale", items, (name) => started.push(name));
    expect(rows.map((row) => row.label)).toEqual(["Run “stale-drafts”"]);
    expect(rows[0].sub).toContain("Off");
    rows[0].run();
    expect(started).toEqual(["stale-drafts"]);
  });

  it("offers them all for no words", () => {
    expect(workflowCommands("", items, () => {})).toHaveLength(2);
  });
});
