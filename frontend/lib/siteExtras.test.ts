import { describe, expect, it } from "vitest";
import { DEFAULT_READING_PREFS, codeLinesShown, parseReadingPrefs } from "./siteExtras";

describe("page tone", () => {
  it("defaults to the site's theme and keeps sepia when stored", () => {
    expect(DEFAULT_READING_PREFS.pageTone).toBe("site");
    expect(parseReadingPrefs(JSON.stringify({ pageTone: "sepia" })).pageTone).toBe("sepia");
    expect(parseReadingPrefs(JSON.stringify({ pageTone: "neon" })).pageTone).toBe("site");
  });
});

describe("paragraph spacing", () => {
  it("is normal unless a known value is stored", () => {
    expect(DEFAULT_READING_PREFS.paragraphSpacing).toBe("normal");
    expect(parseReadingPrefs(JSON.stringify({ paragraphSpacing: "airy" })).paragraphSpacing).toBe("airy");
    expect(parseReadingPrefs(JSON.stringify({ paragraphSpacing: "huge" })).paragraphSpacing).toBe("normal");
  });
});

describe("reading fonts and spacing (M345)", () => {
  it("knows Clear, Atkinson Hyperlegible, as a body face", () => {
    expect(parseReadingPrefs(JSON.stringify({ fontFamily: "clear" })).fontFamily).toBe("clear");
    expect(parseReadingPrefs(JSON.stringify({ fontFamily: "comic" })).fontFamily).toBe("sans");
  });

  it("has two steps of letter and word spacing, off by default", () => {
    expect(DEFAULT_READING_PREFS).toMatchObject({ letterSpacing: "normal", wordSpacing: "normal" });
    const prefs = parseReadingPrefs(JSON.stringify({ letterSpacing: "wider", wordSpacing: "wide" }));
    expect(prefs).toMatchObject({ letterSpacing: "wider", wordSpacing: "wide" });
    expect(parseReadingPrefs(JSON.stringify({ letterSpacing: "huge" })).letterSpacing).toBe("normal");
  });
});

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

describe("code choices", () => {
  it("follows the device when left on auto", () => {
    expect(codeLinesShown("auto", true)).toBe(false);
    expect(codeLinesShown("auto", false)).toBe(true);
  });

  it("lets the reader override the device", () => {
    expect(codeLinesShown("on", true)).toBe(true);
    expect(codeLinesShown("off", false)).toBe(false);
  });

  it("falls back to auto for a stored value it does not know", () => {
    expect(parseReadingPrefs('{"codeLines":"sideways"}').codeLines).toBe("auto");
  });
});
