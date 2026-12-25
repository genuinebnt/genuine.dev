// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentRefused } from "../../../lib/agent/client";
import type { Frame } from "../../../lib/agent/wire";
import { tellNewTurn } from "../../../lib/agent/newTurns";
import { replyOf, useAssistant } from "./useAssistant";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../../lib/agent/estimate", () => ({ loadEstimate: () => Promise.reject(new Error("none")) }));
const startRun = vi.fn();
const followRun = vi.fn();
const turnBack = vi.fn(() => Promise.resolve());
vi.mock("../../../lib/agent/client", async (original) => ({ ...(await original<object>()), startRun: (...args: unknown[]) => startRun(...args), followRun: (...args: unknown[]) => followRun(...args), turnBack: (...args: unknown[]) => turnBack(...(args as [])) }));
const answerWaiting = vi.fn();
vi.mock("../../../lib/agent/jobsStore", async (original) => ({ ...(await original<object>()), answerWaiting: (...args: unknown[]) => answerWaiting(...args) }));
vi.mock("../../../lib/editor/rustTypes", () => ({ lintMermaid: (source: string) => Promise.resolve(source.includes("-->>") ? { ok: false, message: "Parse error on line 2" } : { ok: true }) }));
const leaveWaiting = vi.fn();
const untilStarted = vi.fn();
const takeBack = vi.fn((run: string) => Promise.resolve(Boolean(run)));
vi.mock("../../../lib/agent/waiting", async (original) => ({ ...(await original<object>()), leaveWaiting: (...args: unknown[]) => leaveWaiting(...args), untilStarted: (...args: unknown[]) => untilStarted(...args), takeBack: (run: string) => takeBack(run) }));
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
const answered = (id: string) => ({ ...stored(id), turns_list: [{ run_id: "r1", prompt: "a question", answer: "an answer", status: "finished", created_at: "2026-12-22T10:00:00Z" }] });
/** What a reload does: the page's memory goes, the browser's stores stay. */
async function reload() {
  act(() => root.unmount());
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Probe />));
}

beforeEach(() => {
  window.localStorage.setItem("owner-session-ends", String(Date.now() + 86_400_000));
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("a change with a diagram", () => {
  const proposing = (body: string) => ({ t: "effect", effect: { effect: "request_owner", call: { id: "c1", tool: "docs.insert_block", args: { directive: "mermaid", body } } } });
  const ask = (body: string) => {
    startRun.mockImplementation(async (_request: unknown, onFrame: (frame: unknown) => void) => {
      onFrame({ t: "started", run: "r1", contract: "0.9.0" });
      onFrame(proposing(body));
      await new Promise(() => undefined);
    });
    return act(async () => void chat.send("draw it"));
  };
  const cards = () => chat.turns.flatMap((turn) => (turn.role === "bot" ? turn.view.pending : []));

  it("goes back to the assistant with the parser's words when Mermaid cannot read it, and no card is left", async () => {
    await ask("graph TD\nA -->> B");
    expect(turnBack).toHaveBeenCalledWith("r1", "c1", [{ rule: "mermaid", detail: expect.stringContaining("Parse error on line 2") }]);
    expect(cards()).toEqual([]);
  });

  it("waits for the owner when Mermaid can read it", async () => {
    await ask("graph TD\nA --> B");
    expect(turnBack).not.toHaveBeenCalled();
    expect(cards()).toHaveLength(1);
  });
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

  it("comes back to the open conversation after a reload", async () => {
    getThread.mockImplementation((id: string) => Promise.resolve(answered(id)));
    await act(async () => void chat.openThread("kept"));
    await reload();
    expect(chat.thread?.id).toBe("kept");
    expect(chat.turns).toHaveLength(2);
    expect(chat.restoring).toBe(false);
  });

  it("starts a new chat at once while the conversation left open is still loading", async () => {
    getThread.mockImplementation((id: string) => Promise.resolve(answered(id)));
    await act(async () => void chat.openThread("kept"));
    let arrive = (_: unknown) => {};
    getThread.mockImplementation(() => new Promise((resolve) => (arrive = resolve)));
    await reload();
    expect(chat.restoring).toBe(true);
    await act(async () => chat.newChat());
    expect(chat.restoring).toBe(false);
    await act(async () => arrive(answered("kept")));
    expect(chat.thread).toBeNull();
    expect(chat.turns).toEqual([]);
  });

  it("starts fresh after a reload once New chat was pressed", async () => {
    getThread.mockImplementation((id: string) => Promise.resolve(answered(id)));
    await act(async () => void chat.openThread("kept"));
    await act(async () => chat.newChat());
    getThread.mockClear();
    await reload();
    expect(getThread).not.toHaveBeenCalled();
    expect(chat.turns).toEqual([]);
  });

  it("forgets a remembered conversation that no longer exists", async () => {
    getThread.mockImplementation((id: string) => Promise.resolve(answered(id)));
    await act(async () => void chat.openThread("gone"));
    getThread.mockImplementation(() => Promise.reject(new AgentRefused(404, "The conversations couldn't be loaded.")));
    await reload();
    getThread.mockClear();
    await reload();
    expect(getThread).not.toHaveBeenCalled();
  });

  it("shows a message queued before the tab was closed, and follows it once the server has started it", async () => {
    const waiting = { run: "r2", text: "and then this", files: [], after: null, instead_of: null, problem: null };
    getThread.mockImplementation((id: string) => Promise.resolve({ ...answered(id), waiting_list: [waiting] }));
    let start = () => {};
    untilStarted.mockImplementation(() => new Promise<void>((resolve) => (start = resolve)));
    followRun.mockImplementation(async (_run: string, onFrame: (frame: unknown) => void) => {
      onFrame({ t: "started", run: "r2", contract: "0.9.0" });
      return new Promise(() => undefined);
    });
    await act(async () => void chat.openThread("kept"));
    await reload();

    expect(untilStarted).toHaveBeenLastCalledWith("r2", expect.any(Function), expect.any(AbortSignal));
    expect(chat.turns.at(-2)).toMatchObject({ role: "me", text: "and then this" });
    await act(async () => start());
    expect(followRun).toHaveBeenLastCalledWith("r2", expect.any(Function), expect.any(AbortSignal), expect.any(Function));
    expect(chat.queued).toEqual([]);
    expect(startRun).not.toHaveBeenCalled();
  });

  it("queues a message behind the first one of a conversation in the conversation that one opens", async () => {
    let answer = (_id: string) => {};
    startRun.mockImplementation((request: { onThread: (id: string) => void }) => {
      answer = request.onThread;
      return new Promise(() => undefined);
    });
    leaveWaiting.mockResolvedValue({ run: "r2", thread: "opened" });
    await act(async () => void chat.send("a long question"));
    await act(async () => void chat.queue({ text: "and then this" }));
    expect(leaveWaiting).not.toHaveBeenCalled();
    expect(chat.queued.map((one) => one.text)).toEqual(["and then this"]);
    await act(async () => answer("opened"));
    expect(leaveWaiting).toHaveBeenCalledWith(expect.objectContaining({ prompt: "and then this", thread: "opened" }));
  });

  it("gives the words back when the server could not keep them", async () => {
    startRun.mockImplementation((request: { onThread: (id: string) => void }) => {
      request.onThread("kept");
      return new Promise(() => undefined);
    });
    leaveWaiting.mockRejectedValue(new AgentRefused(429, "8 messages are waiting already."));
    await act(async () => void chat.send("a long question"));
    await act(async () => expect(chat.queue({ text: "and then this" })).rejects.toThrow("8 messages"));
    expect(chat.queued).toEqual([]);
  });

  it("asks again in the place of a turn, and shows only the way that leads there", async () => {
    const turn = (run: string, prompt: string) => ({ run_id: run, prompt, answer: "an answer", status: "finished", created_at: "2026-12-22T10:00:00Z" });
    getThread.mockImplementation((id: string) => Promise.resolve({ ...stored(id), turns_list: [turn("r1", "one"), turn("r2", "two"), turn("r3", "three")] }));
    startRun.mockImplementation(() => new Promise(() => undefined));
    await act(async () => void chat.openThread("kept"));

    await act(async () => void chat.send("two, reworded", { place: { insteadOf: "r2" } }));

    expect(chat.turns.flatMap((item) => (item.role === "me" ? [item.text] : []))).toEqual(["one", "two, reworded"]);
    expect(startRun.mock.calls[0][0]).toMatchObject({ place: { insteadOf: "r2" } });
  });

  it("keeps what a message replied to with it, for asking it again", async () => {
    const about = { run: "r1", quote: "an answer" };
    getThread.mockImplementation((id: string) => Promise.resolve({ ...answered(id), turns_list: [...answered(id).turns_list, { run_id: "r2", prompt: "why?", answer: "so", status: "finished", created_at: "2026-12-22T10:01:00Z", reply_to: about }] }));
    startRun.mockImplementation(() => new Promise(() => undefined));
    await act(async () => void chat.openThread("kept"));
    expect(replyOf(chat.turns, "r2")).toEqual(about);
    expect(replyOf(chat.turns, "r1")).toBeUndefined();

    await act(async () => void chat.send("why, again?", { reply: about }));

    expect(startRun.mock.calls[0][0]).toMatchObject({ reply: about });
    expect(chat.turns.at(-1)).toMatchObject({ prompt: "why, again?", reply: about });
  });
});

describe("answering a change", () => {
  type OnFrame = (frame: Frame) => void;
  const edit = { id: "c1", tool: "docs.replace_text", args: { slug: "wal" } };
  const started: Frame = { t: "started", run: "r1", contract: "0.11.0" } as Frame;
  const view = () => {
    const turn = chat.turns.at(-1);
    if (turn?.role !== "bot") throw new Error("no answer yet");
    return turn;
  };
  /** A run asks for a change, then this browser stops hearing from it. */
  const askThenDrop = async () => {
    startRun.mockImplementation(async (_request: unknown, onFrame: OnFrame) => {
      onFrame(started);
      onFrame({ t: "effect", effect: { effect: "request_owner", call: edit } } as Frame);
    });
    await act(async () => void chat.send("tighten it"));
    expect(view().view.problem?.id).toBe("connection_lost");
  };

  it("reaches the run and follows it again after the connection dropped", async () => {
    await askThenDrop();
    answerWaiting.mockResolvedValue(undefined);
    followRun.mockImplementation(async (_run: string, onFrame: OnFrame) => {
      onFrame(started);
      onFrame({ t: "text", text: "Done." } as Frame);
      return true;
    });
    await act(async () => void chat.decide(view().id, "c1", true));
    expect(answerWaiting).toHaveBeenCalledWith({ run: "r1", call: "c1" }, true, undefined);
    expect(view().view.text).toBe("Done.");
  });

  it("brings the card back, saying the answer did not arrive", async () => {
    await askThenDrop();
    answerWaiting.mockRejectedValue(new TypeError("offline"));
    await act(async () => expect(await chat.decide(view().id, "c1", true)).toBe(false));
    expect(view().view.pending).toEqual([{ kind: "owner", call: edit, unsent: "accept" }]);
  });

  it("says so when the run had ended before the answer", async () => {
    await askThenDrop();
    answerWaiting.mockRejectedValue(new AgentRefused(404, "Not found"));
    followRun.mockResolvedValue(false);
    await act(async () => void chat.decide(view().id, "c1", true));
    expect(view().view.problem?.id).toBe("answer_too_late");
  });
});

describe("a message sent while every place is taken", () => {
  const busy = () => Promise.reject(new AgentRefused(429, "The assistant is already working on 4 requests. Try again when one has finished."));
  const statuses = () => chat.turns.flatMap((turn) => (turn.role === "bot" ? [turn.view.status] : []));

  const standing = { is: "in_line", ahead: 0, working: 4 };
  const inLine = (then: (signal: AbortSignal) => Promise<void>) =>
    untilStarted.mockImplementation((_run: string, onStanding: (standing: object) => void, signal: AbortSignal) => {
      onStanding(standing);
      return then(signal);
    });
  const untilCancelled = (signal: AbortSignal) => new Promise<void>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

  it("is kept by the server, and followed once it has started by itself", async () => {
    let start = () => {};
    startRun.mockImplementation(busy);
    leaveWaiting.mockResolvedValue({ run: "r1", thread: "opened" });
    inLine(() => new Promise<void>((resolve) => (start = resolve)));
    followRun.mockImplementation(async (_run: string, onFrame: (frame: unknown) => void) => {
      onFrame({ t: "started", run: "r1", contract: "0.9.0" });
      return new Promise(() => undefined);
    });
    getThread.mockImplementation((id: string) => Promise.resolve(stored(id)));
    await act(async () => void chat.send("draw it"));
    expect(statuses()).toEqual(["line"]);
    expect(chat.busy).toBe(true);
    expect(chat.thread?.id).toBe("opened");
    await act(async () => start());
    expect(statuses()).toEqual(["streaming"]);
    expect(startRun).toHaveBeenCalledTimes(1);
  });

  it("is taken back on Cancel, and the message sent after it takes its place on screen", async () => {
    startRun.mockImplementationOnce(busy).mockImplementation(() => new Promise(() => undefined));
    leaveWaiting.mockResolvedValue({ run: "r1", thread: "opened" });
    inLine(untilCancelled);
    await act(async () => void chat.send("draw it"));
    await act(async () => chat.stop());
    expect(takeBack).toHaveBeenCalledWith("r1");
    expect(statuses()).toEqual(["unsent"]);
    expect(chat.busy).toBe(false);
    await act(async () => void chat.send("draw it again"));
    expect(chat.turns.filter((one) => one.role === "me").map((one) => (one.role === "me" ? one.text : ""))).toEqual(["draw it again"]);
  });

  it("goes on waiting when the page is left", async () => {
    startRun.mockImplementation(busy);
    leaveWaiting.mockResolvedValue({ run: "r1", thread: "opened" });
    inLine(untilCancelled);
    getThread.mockImplementation((id: string) => Promise.resolve(stored(id)));
    await act(async () => void chat.send("draw it"));
    await reload();
    expect(takeBack).not.toHaveBeenCalled();
  });

  it("says why it could not be started, and lets go of the server's copy with the next message", async () => {
    startRun.mockImplementationOnce(busy).mockImplementation(() => new Promise(() => undefined));
    leaveWaiting.mockResolvedValue({ run: "r1", thread: "opened" });
    inLine(() => Promise.reject(new AgentRefused(400, "The assistant is switched off")));
    await act(async () => void chat.send("draw it"));
    expect(statuses()).toEqual(["failed"]);
    expect(takeBack).not.toHaveBeenCalled();
    await act(async () => void chat.send("draw it"));
    expect(takeBack).toHaveBeenCalledWith("r1");
  });
});

describe("a question asked in the open conversation from elsewhere", () => {
  const asked = [...answered("t1").turns_list, { run_id: "r2", prompt: "asked in ⌘K", answer: null, status: "running", created_at: "2026-12-22T10:01:00Z" }];
  const questions = () => chat.turns.flatMap((turn) => (turn.role === "me" ? [turn.text] : []));

  it("appears in the chat with its answer as it is written", async () => {
    getThread.mockResolvedValueOnce(answered("t1"));
    await act(() => chat.openThread("t1"));
    getThread.mockResolvedValue({ ...stored("t1"), turns_list: asked });
    followRun.mockImplementation(async (_run: string, onFrame: (frame: unknown) => void) => {
      onFrame({ t: "started", run: "r2", contract: "0.13.0" });
      onFrame({ t: "text", text: "Half an ans" });
      await new Promise(() => undefined);
    });
    await act(async () => tellNewTurn({ thread: "t1", run: "r2" }));
    expect(questions()).toEqual(["a question", "asked in ⌘K"]);
    expect(chat.turns.at(-1)).toMatchObject({ view: { text: "Half an ans" } });
  });

  it("waits for the answer being written here", async () => {
    let end: () => void = () => undefined;
    startRun.mockImplementation(async (request: { onThread: (id: string) => void }, onFrame: (frame: unknown) => void) => {
      request.onThread("t1");
      onFrame({ t: "started", run: "r1", contract: "0.13.0" });
      await new Promise<void>((resolve) => (end = resolve));
      onFrame({ t: "finished", run: { id: "r1", state: { state: "done" }, steps: 1, usage: {} } });
    });
    getThread.mockResolvedValue({ ...stored("t1"), turns_list: asked.map((turn) => ({ ...turn, answer: "done", status: "finished" })) });
    await act(async () => void chat.send("a question"));
    await act(async () => tellNewTurn({ thread: "t1", run: "r2" }));
    expect(questions()).toEqual(["a question"]);
    await act(async () => end());
    expect(questions()).toEqual(["a question", "asked in ⌘K"]);
  });

  it("leaves a chat on another conversation alone", async () => {
    getThread.mockResolvedValue(answered("t1"));
    await act(() => chat.openThread("t1"));
    const before = chat.listVersion;
    await act(async () => tellNewTurn({ thread: "t2", run: "r9" }));
    expect(getThread).toHaveBeenCalledTimes(1);
    expect(chat.listVersion).toBe(before + 1);
  });
});
