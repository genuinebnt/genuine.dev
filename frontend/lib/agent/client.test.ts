import { afterEach, describe, expect, it, vi } from "vitest";
import { decideCall, followRun, sendToolResult, startRun, traceDirective } from "./client";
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

describe("what may be someone else's words", () => {
  const sentBy = async (act: () => Promise<unknown>) => {
    const bodies: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return streamed([line({ t: "finished", run: RUN })]);
      }),
    );
    await act();
    return bodies[0];
  };

  it("is said with a question, both ways, so the server never has to guess", async () => {
    const ask = (context?: { text: string; outside: boolean }) => sentBy(() => startRun({ prompt: "hi", thread: null, onThread: () => undefined, context }, () => undefined, new AbortController().signal));
    expect(await ask()).toMatchObject({ context_outside: false });
    expect(await ask({ text: "a file", outside: true })).toMatchObject({ context: "a file", context_outside: true });
  });

  it("is said with what a tool of this browser found", async () => {
    expect(await sentBy(() => sendToolResult("r1", "c1", { ok: true, content: {}, outside: true }))).toMatchObject({ outside: true });
    expect(await sentBy(() => sendToolResult("r1", "c1", { ok: false, message: "no" }))).toMatchObject({ outside: false });
  });
});

describe("followRun", () => {
  const signal = () => new AbortController().signal;

  it("tells what was asked before this browser listened from what is asked now", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        streamed([line({ t: "started", run: "r1", contract: "0.3.0" }), line({ t: "text", text: "a" }), line({ t: "text", text: "b" }), line({ t: "finished", run: RUN })], false, {
          headers: { "x-frames-behind": "2" },
        }),
      ),
    );
    const past: boolean[] = [];

    expect(await followRun("r1", (_frame, before) => past.push(before), signal())).toBe(true);

    expect(past).toEqual([true, true, false, false]);
  });

  it("says so when the server no longer has the run", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 404 })));
    expect(await followRun("r1", () => undefined, signal())).toBe(false);
  });
});

describe("decideCall", () => {
  const answers = (...statuses: number[]) => {
    const fetched = vi.fn(async () => new Response("{}", { status: statuses.shift() ?? 200 }));
    vi.stubGlobal("fetch", fetched);
    vi.useFakeTimers();
    return fetched;
  };

  it("sends the owner's answer once more when the server was not there", async () => {
    const fetched = answers(502, 200);
    const sent = decideCall("r1", "c1", true);
    await vi.runAllTimersAsync();
    await sent;
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it("does not repeat an answer the run refused", async () => {
    const fetched = answers(409);
    await expect(decideCall("r1", "c1", true)).rejects.toMatchObject({ status: 409 });
    expect(fetched).toHaveBeenCalledTimes(1);
  });
});

describe("traceDirective", () => {
  const hash = "9f3c1e8ab2d4f06715c3a9e8d7b6a5f4e3d2c1b0a9f8e7d6c5b4a39281706f5e";

  it("captions the block with the question on one line, so it cannot break the directive", () => {
    expect(traceDirective(hash, 'Which posts\n  mention "hazard pointers"?')).toBe(`:::trace ${hash} "Which posts mention 'hazard pointers'?"\n:::`);
  });

  it("leaves the caption out when there was no question", () => {
    expect(traceDirective(hash, "  ")).toBe(`:::trace ${hash}\n:::`);
  });
});
