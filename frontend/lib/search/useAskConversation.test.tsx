// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyView, type RunView } from "../agent/reducer";
import { useAskConversation, type AskConversation } from "./useAskConversation";

const getThread = vi.fn();
vi.mock("../agent/threads", async (original) => ({ ...(await original<object>()), getThread: (id: string) => getThread(id) }));
const askAssistant = vi.fn();
const rejoinAnswer = vi.fn();
vi.mock("../agent/ask", () => ({ askAssistant: (...args: unknown[]) => askAssistant(...args), rejoinAnswer: (...args: unknown[]) => rejoinAnswer(...args) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let talk: AskConversation;
function Probe() {
  const now = useAskConversation();
  useEffect(() => {
    talk = now;
  });
  return null;
}
const turn = (over: object) => ({ run_id: "r1", prompt: "a question", answer: null, status: "finished", created_at: "2026-12-24T10:00:00Z", ...over });

beforeEach(() => {
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
});

describe("an earlier conversation opened in ⌘K", () => {
  it("goes on with an answer that is still being written", async () => {
    let end: (text: string) => void = () => undefined;
    getThread.mockResolvedValue({ turns_list: [turn({ status: "running" })] });
    rejoinAnswer.mockImplementation((_run: string, _thread: string, _options: unknown, onView: (view: RunView) => void) => {
      onView({ ...emptyView, status: "streaming", text: "Half" });
      return new Promise((resolve) => (end = resolve));
    });
    await act(() => void talk.open("t1"));
    expect(talk.view?.text).toBe("Half");
    await act(async () => end("Half and half"));
    expect(talk.view).toBeNull();
    expect(talk.messages.at(-1)).toMatchObject({ role: "assistant", content: "Half and half" });
  });

  it("says so when its last question got no answer", async () => {
    getThread.mockResolvedValue({ turns_list: [turn({ status: "failed" })] });
    await act(() => talk.open("t1"));
    expect(talk.error).toMatch(/not finished/);
  });

  it("is not shown when ⌘K was closed before it had loaded", async () => {
    let load: (detail: object) => void = () => undefined;
    getThread.mockReturnValue(new Promise((resolve) => (load = resolve)));
    await act(async () => void talk.open("t1"));
    act(() => talk.reset());
    await act(async () => load({ turns_list: [turn({ answer: "old" })] }));
    expect(talk.messages).toEqual([]);
    expect(talk.thread).toBeNull();
  });

  it("gets a question typed before it had loaded", async () => {
    getThread.mockReturnValue(new Promise(() => undefined));
    askAssistant.mockResolvedValue({ text: "yes", thread: "t1" });
    await act(async () => void talk.open("t1"));
    await act(() => talk.send("and then?"));
    expect(askAssistant).toHaveBeenCalledWith("and then?", expect.objectContaining({ thread: "t1" }), expect.any(Function));
    expect(talk.messages).toHaveLength(2);
  });
});
