import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SITE_READING, momentSwitchedOff, motionAttributes, readingDefaults } from "./siteReading";
import { DEFAULT_READING_PREFS, parseReadingPrefs } from "./siteExtras";
import { claimMoment, resetMoments } from "./oneMoment";

afterEach(() => {
  vi.unstubAllGlobals();
  resetMoments();
});

describe("motionAttributes", () => {
  it("puts nothing on the page for full motion with every moment on", () => {
    expect(motionAttributes(DEFAULT_SITE_READING)).toEqual({});
  });

  it("makes Off the reader's reduce-motion and remembers it is the owner's", () => {
    expect(motionAttributes({ ...DEFAULT_SITE_READING, motion: "off" })).toEqual({ motion: "reduce", siteMotion: "off" });
  });

  it("marks Calm and lists each moment switched off", () => {
    const reading = { ...DEFAULT_SITE_READING, motion: "calm" as const, moments: { finish: false, covers: false } };
    expect(motionAttributes(reading)).toEqual({ siteMotion: "calm", momentsOff: "finish covers" });
  });
});

describe("the owner's reading defaults", () => {
  it("fill every field a reader never chose, and a stored choice still wins", () => {
    const defaults = readingDefaults({ ...DEFAULT_SITE_READING, text_size: "large", code_lines: "on" });
    vi.stubGlobal("window", { __siteReading: defaults });
    const untouched = parseReadingPrefs(null);
    expect(untouched.fontScale).toBe("large");
    expect(untouched.codeLines).toBe("on");
    expect(untouched.proseWidth).toBe(DEFAULT_READING_PREFS.proseWidth);
    expect(parseReadingPrefs(JSON.stringify({ fontScale: "small" })).fontScale).toBe("small");
  });
});

describe("a moment the owner switched off", () => {
  it("is refused by claimMoment, so the page shows the finished state without playing it", () => {
    vi.stubGlobal("document", { documentElement: { dataset: { momentsOff: "finish covers" } } });
    expect(momentSwitchedOff("finish")).toBe(true);
    expect(claimMoment("post-finish")).toBe(false);
  });

  it("plays as before when nothing is switched off", () => {
    vi.stubGlobal("document", { documentElement: { dataset: {} } });
    expect(claimMoment("post-finish")).toBe(true);
  });
});
