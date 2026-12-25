import { describe, expect, it } from "vitest";
import { clockText, headWord, progressBar, progressNote, runStatus, stalledFor, type ProgressStatus } from "./progress";
import { emptyView, reduce, type RunView } from "./reducer";

const going: RunView = { ...emptyView, status: "streaming" };
const call = { id: "c1", tool: "site.search", args: { query: "wal" } };
const running = reduce(going, { t: "effect", effect: { effect: "run_tool", call, site: "server" } });
const at = (view: Parameters<typeof runStatus>[0], heardAt = 0) => runStatus(view, { askedAt: 0, heardAt, waitingSince: heardAt });

describe("runStatus", () => {
  it("says it is waiting for the model before anything has arrived", () => {
    const status = at(going);
    expect(status.doing).toBe("Waiting for the model");
    expect(status.wait?.why).toBe("model");
  });

  it("names the heading being written and counts the words apart from it", () => {
    const view = reduce(going, { t: "text", text: `## Why fsync\n\n${"word ".repeat(60)}` });
    expect(at(view).doing).toBe("Writing “Why fsync”");
    expect(at(view).count).toBe("63 words");
  });

  it("goes back to waiting for the model once a tool has finished after some text", () => {
    const wrote = reduce(going, { t: "text", text: "Let me look." });
    const looked = reduce(reduce(wrote, { t: "effect", effect: { effect: "run_tool", call, site: "server" } }), { t: "tool_done", call: "c1", ok: true, ms: 20 });
    expect(at(looked).doing).toBe("Waiting for the model");
  });

  it("says how long a finished run worked, the model's own time included", () => {
    const looked = reduce(running, { t: "tool_done", call: "c1", ok: true, ms: 13 });
    const run = { id: "r1", state: { state: "done" as const }, steps: 2, usage: { input_tokens: 0, output_tokens: 0, cost_micros: 0 }, worked_ms: 41_000 };
    expect(at(reduce(looked, { t: "finished", run })).endedAt).toBe(41_000);
  });

  it("says what a running tool is on, with its note and count", () => {
    const view = reduce(running, { t: "progress", call: "c1", note: "reading matches", done: 3, total: 8 });
    expect(at(view).doing).toBe("Searching the site for “wal” · reading matches · 3 of 8");
  });

  it("never calls a run stalled while it waits for the owner", () => {
    const view = reduce(going, { t: "effect", effect: { effect: "request_owner", call } });
    const status = at(view);
    expect(status.wait?.why).toBe("owner");
    expect(headWord(status, 600_000)).toBe("Needs you");
    expect(stalledFor(status, 600_000)).toBeNull();
  });

  it("counts down a retry and does not call it stalled until the wait is over", () => {
    const status = at(reduce(going, { t: "waiting", why: "rate_limited", ms: 45_000 }));
    expect(status.doing).toBe("The model asked for a pause");
    expect(stalledFor(status, 40_000)).toBeNull();
    expect(progressNote(status, 40_000)).toBe("Your message is kept. Trying again in 5 s.");
    expect(stalledFor(status, 46_000)).toBe(46);
  });

  it("keeps counting a retry down when the server only says it is still there", () => {
    const waiting = reduce(going, { t: "waiting", why: "retrying", ms: 45_000 });
    expect(reduce(waiting, { t: "alive" }).waiting).toBe(waiting.waiting);
  });
});

describe("a quiet run", () => {
  it("is slow while the server still answers and stalled once it does not", () => {
    expect(stalledFor(at(going, 90_000), 100_000)).toBeNull();
    expect(progressNote(at(going, 90_000), 100_000)).toBe("Still waiting for the model. The run goes on if you leave this page.");
    expect(stalledFor(at(going, 60_000), 100_000)).toBe(40);
  });
});

describe("progressBar", () => {
  it("fills by sections where a job still has some queued", () => {
    const job: ProgressStatus = {
      state: "working",
      doing: "Writing section 2 of 3",
      startedAt: 0,
      steps: [
        { id: "a", label: "Part 1", state: "running", steps: [
          { id: "a1", label: "One", state: "done" },
          { id: "a2", label: "Two", state: "running" },
          { id: "a3", label: "Three", state: "queued" },
        ] },
      ],
    };
    expect(progressBar(job)).toEqual({ done: 1, total: 3 });
  });

  it("slides when nobody knows how much there is", () => {
    expect(progressBar(at(running))).toBe("sliding");
  });
});

describe("clockText", () => {
  it("counts in seconds, then minutes and seconds", () => {
    expect(clockText(48_900)).toBe("48 s");
    expect(clockText(108_000)).toBe("1 m 48 s");
    expect(clockText(3_720_000)).toBe("1 h 2 m");
  });
});
