// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DocVersion } from "../../lib/admin/client";
import type { PendingChanges } from "../../lib/admin/types";
import type { SaveState } from "../../lib/editor/saveState";
import { useSaveQueue, type SaveQueue } from "./useSaveQueue";
import { useWorkingCopy } from "./useWorkingCopy";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEXT = { title: "WAL", summary: "", body: "typed", cover_image: null, metadata: {} };

let root: Root | null = null;

/** The editor around the hook: its state against the live post, as a ref and as a render. */
function editor(opened?: PendingChanges) {
  const saveNow: { current: SaveState } = { current: { kind: "saved", at: null } };
  const now = {} as { queue: SaveQueue; copy: ReturnType<typeof useWorkingCopy> };
  function Probe() {
    now.queue = useSaveQueue();
    now.copy = useWorkingCopy({
      slug: "wal",
      live: true,
      save: saveNow.current,
      saveNow,
      queue: now.queue,
      delayMs: 1000,
      paused: false,
      fields: () => TEXT,
      base: { current: "100" },
      opened,
      onKept: () => undefined,
    });
    return null;
  }
  root = createRoot(document.createElement("div"));
  const become = (state: SaveState) => {
    saveNow.current = state;
    act(() => root?.render(<Probe />));
  };
  become(saveNow.current);
  return { now, become, copy: () => now.copy };
}

type Sent = { method: string; body: { copy_version: string | null; base_version: string } };

function server(...answers: { status: number; body: object }[]) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit = {}) => {
      sent.push({ method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
      const answer = answers.shift() ?? { status: 500, body: {} };
      return new Response(JSON.stringify(answer.body), { status: answer.status });
    }),
  );
  return sent;
}

const kept = (version: string) => ({ status: 200, body: { version, updated_at: "2026-12-22T08:00:00Z", writer: null } });
const pending = (version: string, by_assistant = false): PendingChanges => ({ version, saved_at: 1, by_assistant, writer: null });
const post = (changes: PendingChanges | null): DocVersion => ({ version: "100", saved_at: 0, pending: changes });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  act(() => root?.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("useWorkingCopy", () => {
  it("counts typing as kept only until the next edit, and says what each autosave was made on top of", async () => {
    const sent = server(kept("7"), kept("8"));
    const { become, copy } = editor();
    const typed: SaveState = { kind: "dirty" };
    become(typed);
    await wait(1000);
    expect(copy().kept).toBe(typed);

    const more: SaveState = { kind: "dirty" };
    become(more);
    expect(copy().kept).not.toBe(more);
    await wait(1000);
    expect(sent.map(({ body }) => [body.base_version, body.copy_version])).toEqual([
      ["100", null],
      ["100", "7"],
    ]);
  });

  it("says when an autosave failed and tries it again by itself", async () => {
    server({ status: 503, body: {} }, kept("7"));
    const { become, copy } = editor();
    become({ kind: "dirty" });
    await wait(1000);
    expect(copy().failed).not.toBeNull();
    await wait(3000);
    expect(copy().failed).toBeNull();
    expect(copy().pending).not.toBeNull();
  });

  it("stops at pending changes another device wrote until the owner has chosen", async () => {
    const sent = server({ status: 412, body: { code: "edited_elsewhere", version: "9", saved_at: 1 } }, kept("10"));
    const { become, copy } = editor(pending("7"));
    become({ kind: "dirty" });
    await wait(60_000);
    expect(sent).toHaveLength(1);
    expect(copy().elsewhere).toEqual({ version: "9", savedAt: 1 });

    act(() => copy().adoptTheirs());
    await wait(1000);
    expect(sent[1].body.copy_version).toBe("9");
  });

  it("notices the assistant's changes to the live post, and keeping mine is saved on top of them", async () => {
    const sent = server(kept("8"));
    const { become, copy } = editor();
    act(() => copy().ask()(post(pending("7", true))));
    expect(copy().elsewhere).toEqual({ version: "7", savedAt: 1 });

    act(() => copy().adoptTheirs());
    expect(copy().pending).toEqual({ at: 1000, byAssistant: true });
    become({ kind: "dirty" });
    await wait(1000);
    expect(sent[0].body.copy_version).toBe("7");
    expect(copy().pending?.byAssistant).toBe(false);
  });

  it("notices when the pending changes it holds were published or discarded somewhere else", () => {
    const { copy } = editor(pending("7"));
    act(() => copy().ask()(post(pending("7"))));
    expect(copy().elsewhere).toBeNull();
    act(() => copy().ask()(post(null)));
    expect(copy().elsewhere).toEqual({ version: "100", savedAt: 0 });
  });

  it("does not read an answer asked for before its own autosave as someone else's", async () => {
    server(kept("7"));
    const { become, copy } = editor();
    const judge = copy().ask();
    become({ kind: "dirty" });
    await wait(1000);
    act(() => judge(post(null)));
    expect(copy().elsewhere).toBeNull();
  });

  it("does not write a copy that waited behind the save that published its text", async () => {
    const sent = server(kept("7"));
    const { now, become, copy } = editor();
    become({ kind: "dirty" });
    let publish = (_ok: boolean) => undefined as void;
    void now.queue.run(() => new Promise((done) => (publish = done)));
    const waiting = copy().keep();
    become({ kind: "saved", at: 1 });
    publish(true);
    expect(await waiting).toBe(true);
    expect(sent).toHaveLength(0);
  });
});
