import { describe, expect, it } from "vitest";
import { DEFAULT_COMFORT, parseComfortPrefs } from "./comfort";

describe("parseComfortPrefs", () => {
  it("keeps valid choices", () => {
    expect(
      parseComfortPrefs('{"zoom":"125","highContrast":true,"readableFont":true,"slowMotion":true,"density":"compact","adminDensity":"compact"}'),
    ).toEqual({ zoom: "125", highContrast: true, readableFont: true, slowMotion: true, density: "compact", adminDensity: "compact" });
  });

  it("falls back to the defaults for anything unreadable or unknown", () => {
    expect(parseComfortPrefs("{oops")).toEqual(DEFAULT_COMFORT);
    expect(parseComfortPrefs('{"zoom":"300","highContrast":"yes","density":"tiny"}')).toEqual(DEFAULT_COMFORT);
    expect(parseComfortPrefs(null)).toEqual(DEFAULT_COMFORT);
  });

  it("keeps the reader's and the admin's density apart", () => {
    const prefs = parseComfortPrefs('{"adminDensity":"compact"}');
    expect(prefs.density).toBe("comfortable");
    expect(prefs.adminDensity).toBe("compact");
  });
});
