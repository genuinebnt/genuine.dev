// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyView, type RunView } from "../agent/reducer";
import { useAskConversation, type AskConversation } from "./useAskConversation";

const getThread = vi.fn();
vi.mock("../agent/threads", async (original) => ({ ...(await original<object>()), getThread: (id: string) => getThread(id) }));
const followQuestion = vi.fn();
const followAnswer = vi.fn();
vi.mock("../agent/ask", async (original) => ({ ...(await original<object>()), followQuestion: (...args: unknown[]) => followQuestion(...args), followAnswer: (...args: unknown[]) => followAnswer(...args) }));
const decideCall = vi.fn();
vi.mock("../agent/client", async (original) => ({ ...(await original<object>()), decideCall: (...args: unknown[]) => decideCall(...args) }));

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
const mount = () => {
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
};
const turn = (over: object) => ({ run_id: "r1", prompt: "a question", answer: null, status: "finished", created_at: "2026-12-24T10:00:00Z", ...over });
const view = (over: Partial<RunView>): RunView => ({ ...emptyView, status: "done", runId: "r1", ...over });
const texts = () => talk.turns.map(({ view: { text } }) => text);

type OnView = (view: RunView, thread: string | null) => void;
/** Answers the next question with `now`, and returns what ends it. */
function answering(now: RunView, thread = "t1") {
  let end: (last: RunView) => void = () => undefined;
  followQuestion.mockImplementationOnce((_text: string, _options: unknown, onView: OnView) => {
    onView(now, thread);
    return new Promise((resolve) => (end = (last) => resolve({ view: last, thread })));
  });
  return (last: RunView) => act(async () => end(last));
}

beforeEach(() => {
  window.sessionStorage.clear();
  mount();
});
afterEach(() => {
  act(() => root.unmount());
  vi.resetAllMocks();
});

describe("an earlier conversation opened in ⌘K", () => {
  it("goes on with an answer that is still being written", async () => {
    let end: (view: RunView) => void = () => undefined;
    getThread.mockResolvedValue({ turns_list: [turn({ status: "running" })] });
    followAnswer.mockImplementation((_run: string, _thread: string, _options: unknown, onView: (view: RunView) => void) => {
      onView(view({ status: "streaming", text: "Half" }));
      return new Promise((resolve) => (end = resolve));
    });
    await act(async () => void talk.open("t1"));
    expect(talk.sending).toBe(true);
    expect(texts()).toEqual(["Half"]);
    await act(async () => end(view({ text: "Half and half" })));
    expect(talk.sending).toBe(false);
    expect(texts()).toEqual(["Half and half"]);
  });

  it("says so when its last question got no answer", async () => {
    getThread.mockResolvedValue({ turns_list: [turn({ status: "failed" })] });
    await act(() => talk.open("t1"));
    expect(talk.turns.at(-1)?.problem).toEqual({ id: "answer_unfinished" });
  });

  it("is not shown when ⌘K was closed before it had loaded", async () => {
    let load: (detail: object) => void = () => undefined;
    getThread.mockReturnValue(new Promise((resolve) => (load = resolve)));
    await act(async () => void talk.open("t1"));
    act(() => talk.putAway());
    await act(async () => load({ turns_list: [turn({ answer: "old" })] }));
    expect(talk.active).toBe(false);
    expect(talk.kept).toBeNull();
  });

  it("gets a question typed before it had loaded", async () => {
    getThread.mockReturnValue(new Promise(() => undefined));
    followQuestion.mockResolvedValue({ view: view({ text: "yes" }), thread: "t1" });
    await act(async () => void talk.open("t1"));
    await act(() => talk.send("and then?"));
    expect(followQuestion).toHaveBeenCalledWith("and then?", expect.objectContaining({ thread: "t1" }), expect.any(Function));
    expect(talk.turns).toHaveLength(1);
  });
});

describe("⌘K closed over its conversation", () => {
  it("leaves the answer going, and shows it whole when the owner goes on", async () => {
    const end = answering(view({ status: "streaming", text: "Half" }));
    await act(async () => void talk.send("why?"));
    act(() => talk.putAway());
    expect(talk.active).toBe(false);
    expect(talk.kept).toMatchObject({ id: "t1", title: "why?", stands: "answering" });
    await end(view({ text: "Half and half" }));
    getThread.mockResolvedValue({ turns_list: [turn({ answer: "Half and half" })] });
    await act(async () => talk.goOn());
    expect(texts()).toEqual(["Half and half"]);
  });

  it("starts a new conversation with the next question, unless the owner went on with the old one", async () => {
    const end = answering(view({ status: "streaming" }));
    await act(async () => void talk.send("why?"));
    await end(view({ text: "Because" }));
    act(() => talk.putAway());
    answering(view({ status: "streaming" }), "t2");
    await act(async () => void talk.send("another thing"));
    expect(followQuestion).toHaveBeenLastCalledWith("another thing", expect.objectContaining({ thread: null }), expect.any(Function));
    expect(talk.turns.map(({ question }) => question)).toEqual(["another thing"]);
    expect(talk.kept?.id).toBe("t2");
  });

  it("is found again after a reload", async () => {
    const end = answering(view({ status: "streaming" }));
    await act(async () => void talk.send("why?"));
    await end(view({ text: "Because" }));
    act(() => root.unmount());
    mount();
    expect(talk.kept).toMatchObject({ id: "t1", title: "why?" });
    getThread.mockResolvedValue({ turns_list: [turn({ prompt: "why?", answer: "Because" })] });
    await act(async () => talk.goOn());
    expect(texts()).toEqual(["Because"]);
  });

  it("shows what was asked in the chat meanwhile", async () => {
    const end = answering(view({ status: "streaming" }));
    await act(async () => void talk.send("why?"));
    await end(view({ text: "Because" }));
    act(() => talk.putAway());
    getThread.mockResolvedValue({ turns_list: [turn({ answer: "Because" }), turn({ run_id: "r2", answer: "And so" })] });
    await act(async () => talk.goOn());
    expect(texts()).toEqual(["Because", "And so"]);
  });
});

describe("a change that waits in ⌘K", () => {
  const call = (id: string) => ({ id, tool: "docs.replace_text", args: {} });
  const asks = (id: string) => view({ status: "streaming", pending: [{ kind: "owner", call: call(id) }] });

  it("goes when it is accepted, with the owner's words", async () => {
    answering(asks("c1"));
    decideCall.mockResolvedValue(undefined);
    await act(async () => void talk.send("tighten it"));
    expect(talk.waiting).toHaveLength(1);
    await act(async () => void (await talk.decide("c1", true, "shorter")));
    expect(decideCall).toHaveBeenCalledWith("r1", "c1", true, "shorter");
    expect(talk.waiting).toEqual([]);
  });

  it("comes back with the answer that did not arrive", async () => {
    answering(asks("c2"));
    decideCall.mockRejectedValue(new Error("offline"));
    await act(async () => void talk.send("tighten it"));
    await act(async () => void (await talk.decide("c2", false)));
    expect(talk.waiting).toMatchObject([{ unsent: "reject" }]);
  });

  it("is followed again after its answer when the connection had dropped", async () => {
    const end = answering(asks("c3"));
    await act(async () => void talk.send("tighten it"));
    await end({ ...asks("c3"), status: "failed", problem: { id: "connection_lost" } });
    expect(talk.turns.at(-1)?.problem).toBeUndefined();
    decideCall.mockResolvedValue(undefined);
    followAnswer.mockResolvedValue(view({ text: "Done" }));
    await act(async () => void (await talk.decide("c3", true)));
    expect(texts()).toEqual(["Done"]);
  });
});
