import { describe, expect, it } from "vitest";
import { clampTreeWidth, hintSeen, loadMemory, markHintSeen, saveMemory, TREE_MAX, TREE_MIN } from "./memory";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

describe("popup memory", () => {
  it("reads back what was saved for the same page and block", () => {
    const storage = fakeStorage();
    saveMemory(storage, "/posts/a", "cp-1", { file: "src/ring.rs", step: 2 });
    expect(loadMemory(storage, "/posts/a", "cp-1")).toEqual({ file: "src/ring.rs", step: 2 });
    expect(loadMemory(storage, "/posts/a", "cp-2")).toEqual({});
    expect(loadMemory(storage, "/posts/b", "cp-1")).toEqual({});
  });

  it("merges a patch into what is already saved", () => {
    const storage = fakeStorage();
    saveMemory(storage, "/p", "b", { file: "a.rs", step: 1 });
    saveMemory(storage, "/p", "b", { treeWidth: 300 });
    saveMemory(storage, "/p", "b", { step: null });
    expect(loadMemory(storage, "/p", "b")).toEqual({ file: "a.rs", step: null, treeWidth: 300 });
  });

  it("treats damaged or foreign values as nothing remembered", () => {
    const storage = fakeStorage({ "cp.m./p#b": "{not json", "cp.m./p#c": '{"file":7,"step":-1,"treeWidth":"wide"}' });
    expect(loadMemory(storage, "/p", "b")).toEqual({});
    expect(loadMemory(storage, "/p", "c")).toEqual({});
    expect(loadMemory(null, "/p", "b")).toEqual({});
  });

  it("does not throw when storage refuses a write", () => {
    const refusing = { getItem: () => null, setItem: () => { throw new Error("full"); } };
    expect(() => saveMemory(refusing, "/p", "b", { file: "a.rs" })).not.toThrow();
    expect(() => markHintSeen(refusing)).not.toThrow();
  });

  it("shows the hint once per browser", () => {
    const storage = fakeStorage();
    expect(hintSeen(storage)).toBe(false);
    markHintSeen(storage);
    expect(hintSeen(storage)).toBe(true);
  });

  it("keeps the explorer between its limits and leaves room for the code", () => {
    expect(clampTreeWidth(10, 1200)).toBe(TREE_MIN);
    expect(clampTreeWidth(900, 2000)).toBe(TREE_MAX);
    expect(clampTreeWidth(500, 600)).toBe(360);
    expect(clampTreeWidth(250, 1200)).toBe(250);
  });
});
