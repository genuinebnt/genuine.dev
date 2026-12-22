// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAssistant } from "./useAssistant";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../../lib/agent/estimate", () => ({ loadEstimate: () => Promise.reject(new Error("none")) }));
const startRun = vi.fn();
vi.mock("../../../lib/agent/client", async (original) => ({ ...(await original<object>()), startRun: (...args: unknown[]) => startRun(...args) }));
const getThread = vi.fn();
vi.mock("../../../lib/agent/threads", async (original) => ({ ...(await original<object>()), getThread: (id: string) => getThread(id) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let chat: ReturnType<typeof useAssistant>;
function Probe() {
  const now = useAssistant();
  useEffect(() => {
    chat = now;
  });
  return null;
}
const stored = (id: string) => ({ id, title: id, pinned: false, turns_list: [] });

beforeEach(() => {
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
});

describe("the assistant's conversations", () => {
  it("shows the conversation asked for last when an earlier one loads after it", async () => {
    const waiting: Record<string, (detail: unknown) => void> = {};
    getThread.mockImplementation((id: string) => new Promise((resolve) => (waiting[id] = resolve)));
    await act(async () => {
      void chat.openThread("slow");
      void chat.openThread("quick");
      waiting.quick(stored("quick"));
      await Promise.resolve();
      waiting.slow(stored("slow"));
    });
    expect(chat.thread?.id).toBe("quick");
  });

  it("takes the next message after the conversation being answered was deleted", async () => {
    startRun.mockImplementation((request: { onThread: (id: string) => void }, _onFrame: unknown, signal: AbortSignal) => {
      request.onThread("first");
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(new Error("aborted"))));
    });
    await act(async () => void chat.send("a long question"));
    expect(chat.busy).toBe(true);
    await act(async () => chat.changed("first", undefined, true));
    await act(async () => void chat.send("another question"));
    expect(startRun).toHaveBeenCalledTimes(2);
    expect(chat.turns.map((turn) => (turn.role === "me" ? turn.text : turn.prompt))).toEqual(["another question", "another question"]);
  });
});
