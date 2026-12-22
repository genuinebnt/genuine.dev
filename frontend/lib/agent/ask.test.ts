import { describe, expect, it, vi } from "vitest";

const frames: unknown[] = [];
vi.mock("./client", () => ({
  startRun: async (request: { onThread: (id: string) => void }, onFrame: (frame: unknown) => void) => {
    request.onThread("thread-1");
    frames.forEach(onFrame);
  },
}));

import { askAssistant } from "./ask";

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
