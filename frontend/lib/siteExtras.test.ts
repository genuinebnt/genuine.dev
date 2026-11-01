import { describe, expect, it } from "vitest";
import { DEFAULT_READING_PREFS, parseReadingPrefs } from "./siteExtras";

describe("parseReadingPrefs", () => {
  it("gives the defaults for nothing stored or an unreadable value", () => {
    expect(parseReadingPrefs(null)).toEqual(DEFAULT_READING_PREFS);
    expect(parseReadingPrefs("{not json")).toEqual(DEFAULT_READING_PREFS);
  });

  it("keeps valid fields and replaces unknown values one field at a time", () => {
    const prefs = parseReadingPrefs(JSON.stringify({ proseWidth: "wide", notes: "margin", ligatures: false, fontScale: 3 }));
    expect(prefs.proseWidth).toBe("wide");
    expect(prefs.notes).toBe(DEFAULT_READING_PREFS.notes);
    expect(prefs.ligatures).toBe(false);
    expect(prefs.fontScale).toBe(DEFAULT_READING_PREFS.fontScale);
  });

  it("reads the old builds' width default, 'default', as the standard width", () => {
    expect(parseReadingPrefs(JSON.stringify({ proseWidth: "default" })).proseWidth).toBe("standard");
  });
});
