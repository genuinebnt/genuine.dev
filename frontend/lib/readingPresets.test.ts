import { describe, expect, it } from "vitest";
import { presetMatches, parsePresets, withPreset, withoutPreset, MAX_PRESETS } from "./readingPresets";
import { DEFAULT_READING_PREFS, type ReadingPrefs } from "./siteExtras";

const night: ReadingPrefs = { ...DEFAULT_READING_PREFS, fontFamily: "mono", proseWidth: "wide", codeTheme: "dark", zenPage: "night" };

describe("withPreset", () => {
  it("saves the look and leaves out what is open", () => {
    const [preset] = withPreset([], "Night code", { ...night, focusMode: true, ambient: true });
    expect(preset.values).toMatchObject({ fontFamily: "mono", proseWidth: "wide", codeTheme: "dark" });
    expect(preset.values).not.toHaveProperty("focusMode");
  });

  it("replaces a preset of the same name instead of adding a second", () => {
    const first = withPreset([], "Long read", DEFAULT_READING_PREFS);
    const again = withPreset(first, "long read", night);
    expect(again).toHaveLength(1);
    expect(again[0].values.codeTheme).toBe("dark");
  });

  it("keeps only the newest presets when the list is full", () => {
    let list = withPreset([], "p0", DEFAULT_READING_PREFS);
    for (let i = 1; i <= MAX_PRESETS; i++) list = withPreset(list, `p${i}`, DEFAULT_READING_PREFS);
    expect(list).toHaveLength(MAX_PRESETS);
    expect(list[0].name).toBe("p1");
  });

  it("ignores an empty name", () => {
    expect(withPreset([], "   ", night)).toEqual([]);
  });
});

describe("presetMatches", () => {
  it("is true only while every kept setting is the same", () => {
    const [preset] = withPreset([], "Night code", night);
    expect(presetMatches(night, preset)).toBe(true);
    expect(presetMatches({ ...night, fontScale: "large" }, preset)).toBe(false);
  });
});

describe("parsePresets and withoutPreset", () => {
  it("drops unreadable entries", () => {
    expect(parsePresets('[{"name":"a","values":{}},3,{"name":5}]')).toHaveLength(1);
    expect(parsePresets("nope")).toEqual([]);
  });

  it("gives a preset saved before the spacing steps existed their defaults, so it still matches", () => {
    const old = { name: "Long read", values: { fontFamily: "serif", proseWidth: "narrow" } };
    const [preset] = parsePresets(JSON.stringify([old]));
    expect(preset.values).toMatchObject({ fontFamily: "serif", letterSpacing: "normal", wordSpacing: "normal" });
    expect(presetMatches({ ...DEFAULT_READING_PREFS, ...preset.values }, preset)).toBe(true);
  });

  it("removes one by name", () => {
    const list = withPreset(withPreset([], "a", night), "b", night);
    expect(withoutPreset(list, "a").map((p) => p.name)).toEqual(["b"]);
  });
});
