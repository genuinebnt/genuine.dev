import { describe, expect, it } from "vitest";
import { DEFAULT_STATE, isPhone, parseState, reduce, sizeOf, snapPoint, type PanelState } from "./panel";

const vp = { width: 1440, height: 900, top: 56 };

const open = (state: PanelState = DEFAULT_STATE) => reduce(state, { type: "open" });

describe("panel state", () => {
  it("opens from the launcher to compact, grows to expanded and back, and minimises from any open state", () => {
    const compact = open();
    expect(compact.mode).toBe("compact");
    const expanded = reduce(compact, { type: "toggleExpanded" });
    expect(expanded.mode).toBe("expanded");
    expect(reduce(expanded, { type: "toggleExpanded" }).mode).toBe("compact");
    expect(reduce(expanded, { type: "minimise" }).mode).toBe("launcher");
    expect(reduce(DEFAULT_STATE, { type: "toggleExpanded" }).mode).toBe("compact");
  });

  it("keeps an open panel across a page change only while it is pinned", () => {
    const pinned = open();
    expect(reduce(pinned, { type: "navigated" }).mode).toBe("compact");
    const unpinned = reduce(pinned, { type: "togglePin" });
    expect(unpinned.pinned).toBe(false);
    expect(reduce(unpinned, { type: "navigated" }).mode).toBe("launcher");
  });

  it("reset puts it back in its corner without closing it", () => {
    const moved = reduce(open(), { type: "moveTo", place: { fx: 0.2, fy: 0.3 } });
    expect(reduce(moved, { type: "reset" })).toMatchObject({ mode: "compact", place: { fx: 1, fy: 1 } });
  });
});

describe("sizes", () => {
  it("never exceeds the room there is", () => {
    expect(sizeOf("compact", vp)).toEqual({ width: 360, height: 520 });
    expect(sizeOf("expanded", vp)).toEqual({ width: 720, height: Math.round((900 - 56 - 16) * 0.8) });
    const small = { width: 300, height: 400, top: 56 };
    expect(sizeOf("compact", small)).toEqual({ width: 284, height: 328 });
  });

  it("treats a narrow window as a phone", () => {
    expect(isPhone({ width: 390, height: 800, top: 56 })).toBe(true);
    expect(isPhone(vp)).toBe(false);
  });
});

describe("snapPoint", () => {
  const size = { width: 360, height: 520 };

  it("settles against an edge within 24px of it and against both at a corner", () => {
    expect(snapPoint({ x: 20, y: 70 }, size, vp)).toEqual({ x: 8, y: 64 });
    expect(snapPoint({ x: 1440 - 360 - 8 - 10, y: 900 - 520 - 8 - 12 }, size, vp)).toEqual({ x: 1072, y: 372 });
  });

  it("leaves a drag released mid-screen exactly where it was and keeps it inside the window", () => {
    expect(snapPoint({ x: 500, y: 200 }, size, vp)).toEqual({ x: 500, y: 200 });
    expect(snapPoint({ x: -300, y: 5000 }, size, vp)).toEqual({ x: 8, y: 372 });
  });
});

describe("stored state", () => {
  const stored = (mode: string, pinned: boolean) => JSON.stringify({ mode, pinned, place: { fx: 0.5, fy: 0.25 } });

  it("reads a good state back and trusts an open mode only for a pinned panel", () => {
    expect(parseState(stored("expanded", true))).toEqual({ mode: "expanded", pinned: true, place: { fx: 0.5, fy: 0.25 } });
    expect(parseState(stored("expanded", false))?.mode).toBe("launcher");
  });

  it("refuses anything that is not a state", () => {
    for (const raw of [null, "", "nope", "[]", stored("floating", true), JSON.stringify({ mode: "compact", pinned: true, place: { fx: 2, fy: 0 } }), JSON.stringify({ mode: "compact", pinned: "yes", place: { fx: 0, fy: 0 } })]) {
      expect(parseState(raw)).toBeNull();
    }
  });
});

describe("restore", () => {
  it("is the same however many times it is applied, as a remount does", () => {
    const saved = { mode: "expanded" as const, pinned: true, place: { fx: 0.2, fy: 0.8 } };
    const once = reduce(DEFAULT_STATE, { type: "restore", state: saved });
    expect(reduce(once, { type: "restore", state: saved })).toEqual(once);
    expect(once.mode).toBe("expanded");
  });
});
