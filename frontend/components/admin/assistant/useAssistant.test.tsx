// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentRefused } from "../../../lib/agent/client";
import type { Frame } from "../../../lib/agent/wire";
import { useAssistant } from "./useAssistant";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../../lib/agent/estimate", () => ({ loadEstimate: () => Promise.reject(new Error("none")) }));
const startRun = vi.fn();
const followRun = vi.fn();
const turnBack = vi.fn(() => Promise.resolve());
vi.mock("../../../lib/agent/client", async (original) => ({ ...(await original<object>()), startRun: (...args: unknown[]) => startRun(...args), followRun: (...args: unknown[]) => followRun(...args), turnBack: (...args: unknown[]) => turnBack(...(args as [])) }));
const answerWaiting = vi.fn();
vi.mock("../../../lib/agent/jobsStore", async (original) => ({ ...(await original<object>()), answerWaiting: (...args: unknown[]) => answerWaiting(...args) }));
vi.mock("../../../lib/editor/rustTypes", () => ({ lintMermaid: (source: string) => Promise.resolve(source.includes("-->>") ? { ok: false, message: "Parse error on line 2" } : { ok: true }) }));
const waitForRoom = vi.fn();
vi.mock("../../../lib/agent/line", async (original) => ({ ...(await original<object>()), waitForRoom: (...args: unknown[]) => waitForRoom(...args) }));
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

  it("sends the message that was queued before a reload once the run it waited for has ended", async () => {
    startRun.mockImplementation((request: { onThread: (id: string) => void }) => {
      request.onThread("kept");
      return new Promise(() => undefined);
    });
    getThread.mockImplementation((id: string) => Promise.resolve(answered(id)));
    await act(async () => void chat.send("a long question"));
    await act(async () => chat.queue({ text: "and then this" }));
    expect(startRun).toHaveBeenCalledTimes(1);

    await reload();

    expect(startRun).toHaveBeenCalledTimes(2);
    expect(startRun.mock.calls[1][0]).toMatchObject({ prompt: "and then this", thread: "kept" });
    expect(chat.queued).toBeNull();
    expect(window.sessionStorage.getItem("genuine:assistant.queued")).toBeNull();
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

  it("waits its turn, starts by itself and gives its place up once it has started", async () => {
    let turn: (leave: () => void) => void = () => undefined;
    const leave = vi.fn();
    startRun.mockImplementationOnce(busy).mockImplementationOnce(async (_request: unknown, onFrame: (frame: unknown) => void) => {
      expect(leave).not.toHaveBeenCalled();
      onFrame({ t: "started", run: "r1", contract: "0.9.0" });
      expect(leave).toHaveBeenCalled();
      await new Promise(() => undefined);
    });
    waitForRoom.mockImplementation((onStanding: (standing: object) => void) => {
      onStanding({ ahead: 0, working: 4 });
      return new Promise((resolve) => (turn = resolve));
    });
    await act(async () => void chat.send("draw it"));
    expect(statuses()).toEqual(["line"]);
    expect(chat.busy).toBe(true);
    await act(async () => turn(leave));
    expect(statuses()).toEqual(["streaming"]);
    expect(startRun).toHaveBeenCalledTimes(2);
  });

  it("is still waiting after a reload, with the message held behind it", async () => {
    startRun.mockImplementation(busy);
    waitForRoom.mockImplementation((onStanding: (standing: object) => void) => {
      onStanding({ ahead: 0, working: 4 });
      return new Promise(() => undefined);
    });
    await act(async () => void chat.send("draw it"));
    act(() => chat.queue({ text: "and shorten the opening" }));
    await reload();
    expect(statuses()).toEqual(["line"]);
    expect(chat.turns[0]).toMatchObject({ role: "me", text: "draw it" });
    expect(chat.queued?.text).toBe("and shorten the opening");
  });

  it("leaves the line on Cancel, and the message sent after it takes its place on screen", async () => {
    startRun.mockImplementationOnce(busy).mockImplementation(() => new Promise(() => undefined));
    waitForRoom.mockImplementation((onStanding: (standing: object) => void, signal: AbortSignal) => {
      onStanding({ ahead: 0, working: 4 });
      return new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    });
    await act(async () => void chat.send("draw it"));
    await act(async () => chat.stop());
    expect(statuses()).toEqual(["unsent"]);
    expect(chat.busy).toBe(false);
    await act(async () => void chat.send("draw it again"));
    expect(chat.turns.filter((one) => one.role === "me").map((one) => (one.role === "me" ? one.text : ""))).toEqual(["draw it again"]);
  });
});
