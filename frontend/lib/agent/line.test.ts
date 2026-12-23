import { afterEach, describe, expect, it, vi } from "vitest";
import { standingWords, waitForRoom, type Standing } from "./line";

const ownerFetch = vi.hoisted(() => vi.fn());
vi.mock("../auth/session", () => ({ ownerFetch }));

const lines = (...said: object[]) => new Response(said.map((one) => `${JSON.stringify(one)}\n`).join(""));

afterEach(() => vi.useRealTimers());

describe("waiting for a free place", () => {
  it("says where the message stands and resolves when it is its turn, giving the place up only when told", async () => {
    let place: AbortSignal | undefined;
    ownerFetch.mockImplementationOnce(async (_path: string, init: RequestInit) => {
      place = init.signal!;
      return lines({ ahead: 1, working: 4, go: false }, { ahead: 0, working: 4, go: false }, { ahead: 0, working: 3, go: true });
    });
    const seen: Standing[] = [];
    const leave = await waitForRoom((standing) => seen.push(standing), new AbortController().signal);
    expect(seen).toEqual([
      { ahead: 1, working: 4 },
      { ahead: 0, working: 4 },
    ]);
    expect(place?.aborted).toBe(false);
    leave();
    expect(place?.aborted).toBe(true);
  });

  it("joins again when the connection breaks, and gives up when the owner cancels", async () => {
    vi.useFakeTimers();
    ownerFetch.mockResolvedValueOnce(lines({ ahead: 0, working: 4, go: false })).mockResolvedValueOnce(lines({ ahead: 0, working: 3, go: true }));
    const turn = waitForRoom(() => undefined, new AbortController().signal);
    await vi.runAllTimersAsync();
    await expect(turn).resolves.toBeTypeOf("function");

    const cancel = new AbortController();
    ownerFetch.mockResolvedValueOnce(lines({ ahead: 0, working: 4, go: false }));
    const given = waitForRoom(() => undefined, cancel.signal);
    const refused = expect(given).rejects.toThrow();
    cancel.abort();
    await vi.runAllTimersAsync();
    await refused;
  });

  it("names what it waits for", () => {
    expect(standingWords({ ahead: 0, working: 4 })).toBe("Next in line. Starts when one of the 4 finishes.");
    expect(standingWords({ ahead: 0, working: 1 })).toBe("Next in line. Starts when the one running finishes.");
    expect(standingWords({ ahead: 2, working: 4 })).toBe("2 messages are before it. It starts by itself.");
  });
});
