import { describe, expect, it } from "vitest";
import { emptyView, reduce, type Action, type RunView } from "./reducer";
import type { Run, ToolCall } from "./wire";

const call = (id: string): ToolCall => ({ id, tool: "ui.open", args: {} });
const run = (state: Run["state"]): Run => ({
  id: "r1",
  state,
  steps: 2,
  usage: { input_tokens: 1, output_tokens: 1, cost_micros: 1 },
});
const fold = (actions: Action[]): RunView => actions.reduce(reduce, emptyView);

describe("reduce", () => {
  it("collects streamed text and ends done", () => {
    const view = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "text", text: "Hel" },
      { t: "text", text: "lo" },
      { t: "finished", run: run({ state: "done" }) },
    ]);
    expect(view.status).toBe("done");
    expect(view.text).toBe("Hello");
    expect(view.runId).toBe("r1");
  });

  it("asks this browser to run a client tool and forgets it once answered", () => {
    const asked = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "effect", effect: { effect: "run_tool", call: call("c1"), site: "client" } },
      { t: "effect", effect: { effect: "run_tool", call: call("c2"), site: "server" } },
    ]);
    expect(asked.pending).toEqual([{ kind: "browser", call: call("c1") }]);
    expect(reduce(asked, { t: "answered", call: "c1" }).pending).toEqual([]);
  });

  it("holds a call for the owner's permission", () => {
    const view = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "effect", effect: { effect: "request_owner", call: call("c9") } },
    ]);
    expect(view.pending).toEqual([{ kind: "owner", call: call("c9") }]);
  });

  it("shows a refused tool instead of looking stuck", () => {
    const view = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "effect", effect: { effect: "report_denied", call: call("c3"), reason: "not_allowed_for_role" } },
    ]);
    expect(view.denied).toEqual([{ call: call("c3"), reason: "not_allowed_for_role" }]);
  });

  it("tells a pause for the monthly cap from a stop", () => {
    expect(fold([{ t: "started", run: "r1", contract: "0.3.0" }, { t: "finished", run: run({ state: "budget_stopped" }) }]).status).toBe("paused");
    expect(fold([{ t: "started", run: "r1", contract: "0.3.0" }, { t: "finished", run: run({ state: "cancelled" }) }]).status).toBe("stopped");
  });

  it("says what to do when the model or a limit ends the run, and stays quiet on the owner's Stop", () => {
    const end = (state: Run["state"]) => fold([{ t: "started", run: "r1", contract: "0.3.0" }, { t: "finished", run: run(state) }]);
    const timedOut = end({ state: "failed", kind: "model", class: "timeout" });
    expect(timedOut.status).toBe("failed");
    expect(timedOut.error).toContain("stopped answering");
    const outOfTime = end({ state: "failed", kind: "stopped", reason: { rule: "wall_time" } });
    expect(outOfTime.status).toBe("failed");
    expect(outOfTime.error).toContain("ran out of time");
    const ownStop = end({ state: "failed", kind: "stopped", reason: { rule: "cancelled" } });
    expect(ownStop.status).toBe("stopped");
    expect(ownStop.error).toBeUndefined();
  });

  it("clears pending calls when the run ends", () => {
    const view = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "effect", effect: { effect: "request_owner", call: call("c9") } },
      { t: "finished", run: run({ state: "cancelled" }) },
    ]);
    expect(view.pending).toEqual([]);
  });

  it("reports a server fault in a sentence", () => {
    const view = fold([{ t: "started", run: "r1", contract: "0.3.0" }, { t: "failed", message: "It stopped." }]);
    expect(view.status).toBe("failed");
    expect(view.error).toBe("It stopped.");
  });

  it("marks a dropped connection only while the run was still streaming", () => {
    const dropped = fold([{ t: "started", run: "r1", contract: "0.3.0" }, { t: "connection_lost" }]);
    expect(dropped.status).toBe("failed");
    const finished = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "finished", run: run({ state: "done" }) },
      { t: "connection_lost" },
    ]);
    expect(finished.status).toBe("done");
  });

  it("flags a server on a different major contract", () => {
    expect(fold([{ t: "started", run: "r1", contract: "1.0.0" }]).contractMismatch).toBe(true);
  });
});

describe("frames a running tool sends", () => {
  it("leave the screen as it was", () => {
    const before = fold([{ t: "started", run: "r1", contract: "0.4.0" }, { t: "text", text: "Reading" }]);
    const after = fold([
      { t: "started", run: "r1", contract: "0.4.0" },
      { t: "text", text: "Reading" },
      { t: "progress", call: "c1", note: "reading posts", done: 3, total: 40 },
      { t: "partial", call: "c1", content: { found: "wal" } },
      { t: "heartbeat", call: "c1", note: "reading posts" },
    ]);
    expect(after).toEqual(before);
  });
});
