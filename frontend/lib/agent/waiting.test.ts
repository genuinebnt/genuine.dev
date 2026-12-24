import { afterEach, describe, expect, it, vi } from "vitest";
import { leaveWaiting, standingWords, takeBack, untilStarted, type Standing } from "./waiting";

const ownerFetch = vi.hoisted(() => vi.fn());
vi.mock("../auth/session", () => ({ ownerFetch }));

const lines = (...said: object[]) => new Response(said.map((one) => `${JSON.stringify(one)}\n`).join(""));

afterEach(() => {
  vi.useRealTimers();
  ownerFetch.mockReset();
});

describe("a message the server keeps", () => {
  it("is left once, however often it is sent", async () => {
    ownerFetch.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(Response.json({ run: "r1", thread: "t1" }));
    await expect(leaveWaiting({ prompt: "draw it", thread: null })).resolves.toEqual({ run: "r1", thread: "t1" });
    const keys = ownerFetch.mock.calls.map(([, init]) => (init.headers as Record<string, string>)["idempotency-key"]);
    expect(keys[0]).toBe(keys[1]);
  });

  it("says where it stands until its run has begun", async () => {
    const seen: Standing[] = [];
    ownerFetch.mockResolvedValueOnce(lines({ is: "behind" }, { is: "in_line", ahead: 1, working: 4 }, { is: "out" }));
    await untilStarted("r1", (standing) => seen.push(standing), new AbortController().signal);
    expect(seen).toEqual([{ is: "behind" }, { is: "in_line", ahead: 1, working: 4 }]);
  });

  it("asks again for as long as the server cannot be reached, and stops with the reason when the message failed", async () => {
    vi.useFakeTimers();
    for (let broken = 0; broken < 6; broken += 1) ownerFetch.mockRejectedValueOnce(new TypeError("offline"));
    ownerFetch.mockResolvedValueOnce(lines({ is: "failed", problem: "The assistant is switched off" }));
    const waiting = expect(untilStarted("r1", () => undefined, new AbortController().signal)).rejects.toThrow("switched off");
    await vi.runAllTimersAsync();
    await waiting;
    expect(ownerFetch).toHaveBeenCalledTimes(7);
  });

  it("cannot be taken back once it has started", async () => {
    ownerFetch.mockResolvedValueOnce(new Response(null, { status: 409 }));
    await expect(takeBack("r1")).resolves.toBe(false);
  });

  it("names what it waits for", () => {
    const inLine = (ahead: number, working: number) => standingWords({ is: "in_line", ahead, working });
    expect(inLine(0, 4)).toBe("Next in line. Starts when one of the 4 finishes.");
    expect(inLine(0, 1)).toBe("Next in line. Starts when the one running finishes.");
    expect(inLine(2, 4)).toBe("2 messages are before it. It starts by itself.");
  });
});
