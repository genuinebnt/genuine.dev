import { afterEach, describe, expect, it, vi } from "vitest";
import { aboutWord, afterPatch, beforePatch, clearRows, groupThreads, holdsLine, repeatsOutsideWords, stateWord, viewFromStored, type StoredTurn, type ThreadSummary } from "./threads";

const thread = (id: string, updated_at: string, pinned = false): ThreadSummary => ({ id, title: id, pinned, archived: false, turns: 1, updated_at, preview: "", hit: null });

describe("groupThreads", () => {
  const now = new Date(2026, 11, 18, 15, 0);

  it("puts pinned threads first whatever their age, then groups by the day of the last turn", () => {
    const groups = groupThreads(
      [
        thread("old-pinned", new Date(2026, 10, 1).toISOString(), true),
        thread("today", new Date(2026, 11, 18, 9, 0).toISOString()),
        thread("yesterday", new Date(2026, 11, 17, 23, 0).toISOString()),
        thread("this-week", new Date(2026, 11, 13, 12, 0).toISOString()),
        thread("long-ago", new Date(2026, 8, 1).toISOString()),
      ],
      now,
    );

    expect(groups.map((g) => [g.label, g.threads.map((t) => t.id)])).toEqual([
      ["Pinned", ["old-pinned"]],
      ["Today", ["today"]],
      ["Yesterday", ["yesterday"]],
      ["Last 7 days", ["this-week"]],
      ["Earlier", ["long-ago"]],
    ]);
  });

  it("leaves out groups with nothing in them", () => {
    expect(groupThreads([thread("a", new Date(2026, 11, 18, 1, 0).toISOString())], now).map((g) => g.label)).toEqual(["Today"]);
  });
});

describe("viewFromStored", () => {
  const stored = (status: StoredTurn["status"], answer: string | null): StoredTurn => ({ run_id: "r1", prompt: "q", answer, status, created_at: "2026-12-18T10:00:00Z" });

  it("shows a finished turn as done with its answer", () => {
    expect(viewFromStored(stored("finished", "hello"))).toMatchObject({ status: "done", text: "hello", runId: "r1" });
  });

  it("shows a turn cut off with the page as stopped, never as still going", () => {
    expect(viewFromStored(stored("running", null))).toMatchObject({ status: "stopped", text: "" });
    expect(viewFromStored(stored("stopped", "half"))).toMatchObject({ status: "stopped", text: "half" });
  });

  it("says a failed turn failed", () => {
    expect(viewFromStored(stored("failed", "")).status).toBe("failed");
  });
});

describe("archiving a thread in the list", () => {
  const rows = [thread("a", "2026-12-18T09:00:00Z"), thread("b", "2026-12-17T09:00:00Z"), thread("c", "2026-12-16T09:00:00Z")];

  it("takes the thread out at once and puts it back in its place when the server refuses", () => {
    const archived = afterPatch(rows, "b", { archived: true });
    expect(archived.map((row) => row.id)).toEqual(["a", "c"]);
    expect(beforePatch(archived, rows[1], 1)).toEqual(rows);
  });

  it("restores a pin to its old value without moving the thread", () => {
    const pinned = afterPatch(rows, "b", { pinned: true });
    expect(pinned[1].pinned).toBe(true);
    expect(beforePatch(pinned, rows[1], 1)).toEqual(rows);
  });
});

describe("clearing a conversation", () => {
  const holds = { messages: 14, runs: 3, working: true, memories: 0, proposed: 2 };

  it("says what the conversation holds, and leaves out what it does not", () => {
    expect(holdsLine(holds)).toBe("14 messages · 3 runs · 2 memories proposed");
    expect(holdsLine({ ...holds, messages: 1, runs: 1, proposed: 0 })).toBe("1 message · 1 run");
  });

  it("names what stays unless it is ticked", () => {
    const detail = (over: Partial<typeof holds>, part: string) => clearRows({ ...holds, ...over }).find((row) => row.part === part)?.detail;
    expect(detail({ memories: 1, proposed: 0 }, "memories")).toBe("1 memory stays unless you tick this");
    expect(detail({ memories: 0, proposed: 0 }, "memories")).toBe("none were learned here");
    expect(detail({ working: false }, "working")).toBe("it has not kept any yet");
  });
});

describe("how a conversation stands", () => {
  it("is said only when there is something to say", () => {
    expect(stateWord("needs_you")?.text).toBe("needs you");
    expect(stateWord("idle")).toBeNull();
    expect(stateWord(undefined)).toBeNull();
  });

  it("calls a document a post, as the rest of the site does", () => {
    expect(aboutWord("document")).toBe("post");
    expect(aboutWord(null)).toBeNull();
  });
});

describe("repeatsOutsideWords", () => {
  afterEach(() => vi.unstubAllGlobals());
  const serverSays = (turn: Partial<StoredTurn> | null) => vi.stubGlobal("fetch", async () => (turn ? new Response(JSON.stringify({ turns_list: [{ run_id: "r1", ...turn }] })) : new Response("", { status: 500 })));

  it("clears an answer only when its turn has ended without outside words", async () => {
    serverSays({ status: "finished", outside_text: false });
    expect(await repeatsOutsideWords("t1", "r1")).toBe(false);
    serverSays({ status: "finished", outside_text: true });
    expect(await repeatsOutsideWords("t1", "r1")).toBe(true);
  });

  it("does not clear one it cannot be sure of", async () => {
    serverSays({ status: "running", outside_text: false });
    expect(await repeatsOutsideWords("t1", "r1")).toBe(true);
    serverSays(null);
    expect(await repeatsOutsideWords("t1", "r1")).toBe(true);
  });
});
