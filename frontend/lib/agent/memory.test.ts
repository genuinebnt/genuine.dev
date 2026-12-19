import { describe, expect, it } from "vitest";
import { describeCall, usage } from "./memory";

describe("describeCall", () => {
  it("shows the note a memory proposal would keep, with buttons that say what they do", () => {
    const described = describeCall({ id: "c1", tool: "memory.remember", args: { text: "  Prefers short posts " } });
    expect(described).toMatchObject({ title: "Remember this", detail: "Prefers short posts", allow: "Remember", refuse: "Not now" });
  });

  it("says when a note applies to every request", () => {
    expect(describeCall({ id: "c1", tool: "memory.remember", args: { text: "x", always: true } }).title).toBe("Remember this for every request");
  });

  it("falls back to the tool's name for any other call", () => {
    expect(describeCall({ id: "c2", tool: "docs.delete", args: {} })).toMatchObject({ detail: "docs.delete", allow: "Allow", refuse: "Refuse" });
  });

  it("survives arguments of the wrong shape", () => {
    expect(describeCall({ id: "c3", tool: "memory.remember", args: null }).detail).toBeUndefined();
  });
});

describe("usage", () => {
  const now = new Date("2026-12-19T12:00:00Z");
  it("says so when a memory was never recalled", () => {
    expect(usage({ uses: 0, last_used_at: null }, now)).toBe("not used yet");
  });
  it("counts days since the last use", () => {
    expect(usage({ uses: 3, last_used_at: "2026-12-17T10:00:00Z" }, now)).toBe("3 uses · last 2 days ago");
    expect(usage({ uses: 1, last_used_at: "2026-12-19T01:00:00Z" }, now)).toBe("1 use · last today");
  });
});
