import { afterEach, describe, expect, it, vi } from "vitest";
import { startRun } from "./client";
import type { Frame } from "./wire";

const line = (frame: object) => `${JSON.stringify(frame)}\n`;
const RUN = { id: "r1", state: { state: "done" }, steps: 1, usage: { input_tokens: 1, output_tokens: 1, cost_micros: 1 } };

/** A response whose body sends `chunks`, then either ends or breaks the way a dropped connection does. */
function streamed(chunks: string[], breaks = false, init: ResponseInit = {}): Response {
  const queue = [...chunks];
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = queue.shift();
      if (chunk !== undefined) controller.enqueue(new TextEncoder().encode(chunk));
      else if (breaks) controller.error(new TypeError("network error"));
      else controller.close();
    },
  });
  return new Response(body, { status: 200, ...init });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("startRun", () => {
  it("picks a broken stream up again from the frame it had reached", async () => {
    vi.useFakeTimers();
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        urls.push(url);
        if (urls.length === 1) return streamed([line({ t: "started", run: "r1", contract: "0.3.0" }), line({ t: "text", text: "Hel" })], true);
        return streamed([line({ t: "text", text: "lo" }), line({ t: "finished", run: RUN })]);
      }),
    );
    const frames: Frame[] = [];

    const done = startRun({ prompt: "hi", thread: null, onThread: () => undefined }, (frame) => frames.push(frame), new AbortController().signal);
    await vi.runAllTimersAsync();
    await done;

    expect(urls[1]).toMatch(/\/api\/admin\/agent\/runs\/r1\/events\?after=2$/);
    expect(frames.map((frame) => frame.t)).toEqual(["started", "text", "text", "finished"]);
  });

  it("stops trying when the run is gone from the server", async () => {
    vi.useFakeTimers();
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls += 1;
        if (calls === 1) return streamed([line({ t: "started", run: "r1", contract: "0.3.0" })], true);
        return new Response("", { status: 404 });
      }),
    );

    const done = startRun({ prompt: "hi", thread: null, onThread: () => undefined }, () => undefined, new AbortController().signal);
    await vi.runAllTimersAsync();
    await done;

    expect(calls).toBe(2);
  });

  it("retries a start that never reached the server with the same request key", async () => {
    const keys: (string | undefined)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        keys.push((init.headers as Record<string, string>)["idempotency-key"]);
        if (keys.length === 1) throw new TypeError("network error");
        return streamed([line({ t: "started", run: "r1", contract: "0.3.0" }), line({ t: "finished", run: RUN })]);
      }),
    );
    const frames: Frame[] = [];

    await startRun({ prompt: "hi", thread: null, onThread: () => undefined }, (frame) => frames.push(frame), new AbortController().signal);

    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
    expect(frames.map((frame) => frame.t)).toEqual(["started", "finished"]);
  });
});
