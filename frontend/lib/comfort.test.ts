import { describe, expect, it } from "vitest";
import { parseComfortPrefs } from "./comfort";

describe("parseComfortPrefs", () => {
  it("keeps valid choices", () => {
    expect(parseComfortPrefs('{"zoom":"125","highContrast":true,"readableFont":true,"slowMotion":true}')).toEqual({ zoom: "125", highContrast: true, readableFont: true, slowMotion: true });
  });

  it("falls back to the defaults for anything unreadable or unknown", () => {
    expect(parseComfortPrefs("{oops")).toEqual({ zoom: "100", highContrast: false, readableFont: false, slowMotion: false });
    expect(parseComfortPrefs('{"zoom":"300","highContrast":"yes"}')).toEqual({ zoom: "100", highContrast: false, readableFont: false, slowMotion: false });
    expect(parseComfortPrefs(null)).toEqual({ zoom: "100", highContrast: false, readableFont: false, slowMotion: false });
  });
});
