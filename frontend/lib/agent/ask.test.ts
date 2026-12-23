import { describe, expect, it, vi } from "vitest";

const frames: unknown[] = [];
const sendToolResult = vi.fn(async () => undefined);
vi.mock("./clientActions", () => ({ answerCall: async () => ({ ok: true, content: "seen", outside: false }) }));
vi.mock("./client", () => ({
  AgentRefused: class extends Error {},
  sendToolResult: (...args: unknown[]) => sendToolResult(...(args as [])),
  startRun: async (request: { onThread: (id: string) => void }, onFrame: (frame: unknown) => void) => {
    request.onThread("thread-1");
    frames.forEach(onFrame);
  },
}));

import { answerOf, askAssistant, followQuestion } from "./ask";
import { emptyView, type RunView } from "./reducer";

const started = { t: "started", run: "r1", contract: "0.3.0" };
const finished = { t: "finished", run: { id: "r1", state: { state: "done" } } };

describe("askAssistant", () => {
  it("returns the text of a finished run and the thread it belongs to", async () => {
    frames.splice(0, frames.length, started, { t: "text", text: "Hello " }, { t: "text", text: "there" }, finished);
    expect(await askAssistant("hi", { thread: null })).toEqual({ text: "Hello there", thread: "thread-1" });
  });

  it("says why a run that failed did not answer", async () => {
    frames.splice(0, frames.length, started, { t: "finished", run: { id: "r1", state: { state: "failed", kind: "model", class: "rate_limited" } } });
    await expect(askAssistant("hi", { thread: null })).rejects.toThrow(/service reached its limit\. Your message is kept/);
  });

  it("says so when the stream ends before the run does", async () => {
    frames.splice(0, frames.length, started, { t: "text", text: "partial" });
    await expect(askAssistant("hi", { thread: null })).rejects.toThrow(/connection dropped/);
  });

  it("does not return an empty answer as if it were one", async () => {
    frames.splice(0, frames.length, started, finished);
    await expect(askAssistant("hi", { thread: null })).rejects.toThrow(/did not answer/);
  });
});

describe("followQuestion", () => {
  it("names the conversation with the first frame, so it can be opened while the answer is written", async () => {
    frames.splice(0, frames.length, started, { t: "text", text: "Hel" }, { t: "text", text: "lo" }, finished);
    const seen: [string, string | null][] = [];
    await followQuestion("hi", { thread: null }, (view, thread) => seen.push([view.text, thread]));
    expect(seen).toEqual([["", "thread-1"], ["Hel", "thread-1"], ["Hello", "thread-1"], ["Hello", "thread-1"]]);
  });

  it("answers a tool the browser runs, so the run does not wait for it", async () => {
    const call = { id: "c1", tool: "ui.snapshot", args: {} };
    frames.splice(0, frames.length, started, { t: "effect", effect: { effect: "run_tool", site: "client", call } }, finished);
    await followQuestion("what is on this page?", { thread: null });
    await vi.waitFor(() => expect(sendToolResult).toHaveBeenCalledWith("r1", "c1", { ok: true, content: "seen", outside: false }));
  });
});

describe("answerOf", () => {
  const going = (over: Partial<RunView> = {}): RunView => ({ ...emptyView, status: "streaming", ...over });

  it("waits until the first word, then grows", () => {
    expect(answerOf(going(), "Answer")).toEqual({ phase: "waiting", label: "Answer" });
    expect(answerOf(going({ text: "On x86" }), "Answer")).toEqual({ phase: "streaming", label: "Answer", text: "On x86" });
  });

  it("says a run that waits for the owner needs them, and keeps what it wrote", () => {
    const call = { id: "c1", tool: "docs.replace_text", args: {} };
    const answer = answerOf(going({ text: "I would shorten it.", pending: [{ kind: "owner", call }] }), "Answer");
    expect(answer).toMatchObject({ phase: "failed", partial: "I would shorten it." });
    expect(answer.phase === "failed" && answer.message).toMatch(/needs your OK/);
  });

  it("goes back to nothing when the owner stopped it before a word was written", () => {
    expect(answerOf({ ...emptyView, status: "stopped" }, "Answer")).toEqual({ phase: "idle" });
  });
});
