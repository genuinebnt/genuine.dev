import { describe, expect, it } from "vitest";
import { emptyView, type RunView } from "./reducer";
import { silentSeconds, STALL_AFTER_MS, tabState } from "./stall";
import type { ToolCall } from "./wire";

const going: RunView = { ...emptyView, status: "streaming" };
const call = { id: "c1", name: "x.y", args: {} } as unknown as ToolCall;

describe("silentSeconds", () => {
  it("is null until the run has been silent for the stall time, then counts whole seconds", () => {
    expect(silentSeconds(going, 0, STALL_AFTER_MS - 1)).toBeNull();
    expect(silentSeconds(going, 0, STALL_AFTER_MS)).toBe(30);
    expect(silentSeconds(going, 0, 41_900)).toBe(41);
  });

  it("is null when the quiet is on purpose: waiting for the owner, paused, or not running at all", () => {
    const later = STALL_AFTER_MS * 3;
    expect(silentSeconds({ ...going, pending: [{ kind: "owner", call }] }, 0, later)).toBeNull();
    expect(silentSeconds({ ...going, held: true }, 0, later)).toBeNull();
    expect(silentSeconds({ ...going, status: "done" }, 0, later)).toBeNull();
  });
});

describe("tabState", () => {
  it("says who is waiting on whom: the run is working, stalled, or needs the owner", () => {
    expect(tabState(going, null)).toBe("Working");
    expect(tabState(going, 35)).toBe("Stalled");
    expect(tabState({ ...going, pending: [{ kind: "browser", call }] }, null)).toBe("Needs you");
    expect(tabState({ ...going, status: "failed" }, null)).toBeNull();
  });
});
