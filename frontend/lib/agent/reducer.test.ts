import { describe, expect, it } from "vitest";
import { answeredBy } from "../ai/answeredBy";
import { say } from "./messages";
import { asPartialCard, emptyView, isGoing, reduce, type Action, type RunView } from "./reducer";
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
    expect(timedOut.problem?.id).toBe("model_stalled");
    const outOfTime = end({ state: "failed", kind: "stopped", reason: { rule: "wall_time" } });
    expect(outOfTime.status).toBe("failed");
    expect(outOfTime.problem?.id).toBe("wall_time");
    const ownStop = end({ state: "failed", kind: "stopped", reason: { rule: "cancelled" } });
    expect(ownStop.status).toBe("stopped");
    expect(ownStop.problem).toBeUndefined();
    const gaveUp = end({ state: "failed", kind: "stopped", reason: { rule: "gave_up", reason: "No tool can read that file." } });
    expect(gaveUp.status).toBe("failed");
    expect(gaveUp.problem).toMatchObject({ id: "gave_up", vars: { reason: "No tool can read that file." } });
    const sameFailure = end({ state: "failed", kind: "stopped", reason: { rule: "repeated_failure", tool: "links.check" } });
    expect(say(sameFailure.problem!).means).toContain("“links check” could not finish.");
  });

  it("goes on by itself when there is budget again", () => {
    const paused = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "effect", effect: { effect: "suspend" } },
    ]);
    expect(paused.status).toBe("paused");
    expect(isGoing(paused)).toBe(true);
    expect(reduce(paused, { t: "effect", effect: { effect: "release" } }).status).toBe("streaming");
  });

  it("asks again when an answer never reached the run, unless the run has ended since", () => {
    const item = { kind: "owner" as const, call: call("c1") };
    const answered = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "effect", effect: { effect: "request_owner", call: item.call } },
      { t: "answered", call: "c1" },
    ]);
    expect(reduce(answered, { t: "unanswered", item }).pending).toEqual([item]);
    const ended = reduce(answered, { t: "finished", run: run({ state: "done" }) });
    expect(reduce(ended, { t: "unanswered", item }).pending).toEqual([]);
  });

  it("does not ask again about calls that were answered before this screen joined the run", () => {
    const asked = (id: string): Action => ({ t: "effect", effect: { effect: "request_owner", call: call(id) } });
    const joined: Action[] = [{ t: "started", run: "r1", contract: "0.3.0" }, asked("c1")];
    expect(fold([...joined, { t: "effect", effect: { effect: "run_tool", call: call("c1"), site: "server" } }]).pending).toEqual([]);
    expect(fold([...joined, { t: "effect", effect: { effect: "report_denied", call: call("c1"), reason: "denied_by_owner" } }]).pending).toEqual([]);
    expect(fold([...joined, { t: "text", text: "Done." }]).pending).toEqual([]);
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
    expect(view.problem).toEqual({ id: "run_fault", detail: "It stopped." });
  });

  it("shows a wait until the run does something again", () => {
    const waiting = fold([
      { t: "started", run: "r1", contract: "0.3.0" },
      { t: "waiting", why: "circuit_open", ms: 30_000 },
    ]);
    expect(waiting.waiting).toEqual({ why: "circuit_open", ms: 30_000 });
    expect(waiting.status).toBe("streaming");
    expect(reduce(waiting, { t: "text", text: "Back." }).waiting).toBeUndefined();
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

describe("pausing a run", () => {
  it("marks the run held until it is released, and keeps what it had", () => {
    const start: Action[] = [{ t: "started", run: "r1", contract: "0.8.0" }, { t: "text", text: "Reading" }];
    const held = fold([...start, { t: "effect", effect: { effect: "hold" } }]);
    expect(held.held).toBe(true);
    expect(held.text).toBe("Reading");
    expect(held.status).toBe("streaming");
    expect(fold([...start, { t: "effect", effect: { effect: "hold" } }, { t: "effect", effect: { effect: "release" } }]).held).toBe(false);
  });
});

describe("the steps of a run", () => {
  const start: Action[] = [
    { t: "started", run: "r1", contract: "0.5.0" },
    { t: "effect", effect: { effect: "run_tool", site: "server", call: { id: "c1", tool: "docs.get", args: { slug: "wal" } } } },
  ];

  it("lists a server tool call as running until its end arrives, with what it said", () => {
    const view = fold([...start, { t: "progress", call: "c1", note: "reading", done: 1, total: 4 }, { t: "heartbeat", call: "c1" }]);
    expect(view.steps).toEqual([{ call: { id: "c1", tool: "docs.get", args: { slug: "wal" } }, state: "running", note: "reading", done: 1, total: 4 }]);
  });

  it("marks the step done or failed with how long it took", () => {
    expect(fold([...start, { t: "tool_done", call: "c1", ok: true, ms: 14 }]).steps[0]).toMatchObject({ state: "ok", ms: 14 });
    expect(fold([...start, { t: "tool_done", call: "c1", ok: false, ms: 3 }]).steps[0]).toMatchObject({ state: "failed", ms: 3 });
  });

  it("does not list a call the browser runs as a server step", () => {
    const view = fold([{ t: "effect", effect: { effect: "run_tool", site: "client", call: call("c2") } }]);
    expect(view.steps).toEqual([]);
    expect(view.pending).toHaveLength(1);
  });

  it("keeps what the owner added to a run, in order, and a wait the owner chose is a new view", () => {
    const going = fold([{ t: "started", run: "r1", contract: "0.3.0" }]);
    const steered = reduce(reduce(going, { t: "steered", text: "skip the code" }), { t: "steered", text: "and the tables" });
    expect(steered.steered).toEqual(["skip the code", "and the tables"]);
    const waited = reduce(steered, { t: "keep_waiting" });
    expect(waited).not.toBe(steered);
    expect(waited).toEqual(steered);
  });
});

describe("the checker", () => {
  const going = reduce(emptyView, { t: "started", run: "r1", contract: "0.9.0" });

  it("says it is checking while a proposal has no card yet, and stops saying so when the card or the answer comes", () => {
    const checking = reduce(going, { t: "checking", call: "c1" });
    expect(checking.checking).toBe("Checking the proposal");

    const asked = reduce(checking, { t: "effect", effect: { effect: "request_owner", call: { id: "c1", tool: "docs.replace_text", args: {} } } });
    expect(asked.checking).toBeUndefined();
    expect(reduce(checking, { t: "text", text: "Fixed." }).checking).toBeUndefined();
  });

  it("keeps what is still open for the card of the call it was found for", () => {
    const findings = [{ rule: "unclosed code fence", detail: "the replacement opens one it never closes" }];

    const view = reduce(going, { t: "checked", call: "c3", findings });

    expect(view.checks).toEqual({ c3: findings });
  });
});

describe("long work", () => {
  const estimate = { runs: 12, p50_ms: 41_000, p90_ms: 56_000, cost_p50_micros: 30_000 };

  it("keeps the estimate asked for at send when the stream starts afterwards", () => {
    const view = fold([{ t: "estimated", estimate }, { t: "started", run: "r1", contract: "0.9.0" }]);

    expect(view.estimate).toEqual(estimate);
  });

  it("shows what a tool found early as a card, replaced as it finds more", () => {
    const first = { title: "Read so far", items: [{ label: "wal-explained" }] };
    const more = { title: "Read so far", items: [{ label: "wal-explained" }, { label: "memory-ordering", detail: "twice" }] };

    const view = fold([
      { t: "started", run: "r1", contract: "0.9.0" },
      { t: "partial", call: "c1", content: first },
      { t: "partial", call: "c1", content: more },
    ]);

    expect(view.partials).toEqual({ c1: more });
  });

  it("links a line of a partial result to a web page and to nothing else", () => {
    const item = (href: string) => ({ label: "A page", href });
    const card = asPartialCard({ title: "Read so far", items: [item("https://example.org/a"), item("javascript:alert(1)"), item("/admin")] });
    expect(card?.items.map((line) => line.href)).toEqual(["https://example.org/a", undefined, undefined]);
  });

  it("sets aside a partial result that is not a title with lines", () => {
    const view = fold([
      { t: "started", run: "r1", contract: "0.9.0" },
      { t: "partial", call: "c1", content: { found: "wal" } },
      { t: "partial", call: "c2", content: { title: "Nothing yet", items: [] } },
    ]);

    expect(view.partials).toBeUndefined();
  });
});

describe("an answer that did not get through", () => {
  const item = { kind: "owner" as const, call: { id: "c1", tool: "docs.replace_text", args: {} }, unsent: "accept" as const };

  it("asks again after the connection to the run was lost, since the run may still wait", () => {
    const lost = reduce({ ...emptyView, status: "streaming", runId: "r1" }, { t: "connection_lost" });
    expect(reduce(lost, { t: "unanswered", item }).pending).toEqual([item]);
  });

  it("asks nothing more of a run that ended", () => {
    expect(reduce({ ...emptyView, status: "done" }, { t: "unanswered", item }).pending).toEqual([]);
  });

  it("names each model that answered once, in turn", () => {
    const view = fold([{ t: "started", run: "r", contract: "0.14.0" }, { t: "answering", model: "light" }, { t: "text", text: "One. " }, { t: "answering", model: "strong" }, { t: "answering", model: "strong" }]);
    expect(view.models).toEqual(["light", "strong"]);
    expect(answeredBy(view.models ?? [])).toBe("light started, strong took over");
    expect(answeredBy(["strong"])).toBe("Answered by strong");
  });
});
