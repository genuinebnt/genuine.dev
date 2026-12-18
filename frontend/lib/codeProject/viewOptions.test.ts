import { describe, expect, it } from "vitest";
import { DEFAULT_VIEW, loadViewOptions, parseViewOptions, saveViewOptions, stepTextSize, VIEW_STORAGE_KEY } from "./viewOptions";

describe("stepTextSize", () => {
  it("moves along the ladder and stops at the ends", () => {
    expect(stepTextSize(100, 1)).toBe(110);
    expect(stepTextSize(100, -1)).toBe(90);
    expect(stepTextSize(80, -1)).toBe(80);
    expect(stepTextSize(140, 1)).toBe(140);
  });
});

describe("parseViewOptions", () => {
  it("keeps good values and replaces bad ones with the defaults", () => {
    expect(parseViewOptions(JSON.stringify({ wrap: true, dim: "yes", textSize: 111, changes: "result" }))).toEqual({
      ...DEFAULT_VIEW,
      wrap: true,
      changes: "result",
    });
  });
  it("survives nothing, garbage and a throwing store", () => {
    expect(parseViewOptions(null)).toEqual(DEFAULT_VIEW);
    expect(parseViewOptions("{nope")).toEqual(DEFAULT_VIEW);
    expect(loadViewOptions({ getItem: () => { throw new Error("blocked"); } })).toEqual(DEFAULT_VIEW);
    expect(() => saveViewOptions({ setItem: () => { throw new Error("full"); } }, DEFAULT_VIEW)).not.toThrow();
  });
  it("round-trips through storage", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    saveViewOptions(storage, { ...DEFAULT_VIEW, textSize: 120, lineNumbers: false });
    expect(store.has(VIEW_STORAGE_KEY)).toBe(true);
    expect(loadViewOptions(storage)).toEqual({ ...DEFAULT_VIEW, textSize: 120, lineNumbers: false });
  });
});
