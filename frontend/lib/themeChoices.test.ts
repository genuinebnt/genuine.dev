import { describe, expect, it } from "vitest";
import { asItComes, isIdle, isOn, layoutOff, placesOf, placesOff, switchPart } from "./themeChoices";
import { ownOf, setOption } from "./themeOptions";

describe("the switches of a theme's parts", () => {
  it("come on, but for the line beside a series", () => {
    expect(placesOf("christmas").filter((place) => !isOn({}, "christmas", place))).toEqual(["beside"]);
  });

  it("have none for other pages where a theme has one scene, and the page keeps no room for more", () => {
    expect(placesOf("megacity")).toContain("places");
    expect(placesOf("autumn")).not.toContain("places");
    expect([...placesOff({}, "autumn")]).toEqual(["calm", "places", "beside"]);
  });

  it("have none for being calmer where that looks the same: there every card is dressed", () => {
    expect(placesOf("christmas")).toContain("calm");
    expect(placesOf("autumn")).not.toContain("calm");
    expect(isOn({}, "autumn", "calm")).toBe(false);
  });

  it("are kept only where they differ from how the theme comes", () => {
    const off = switchPart({}, "christmas", "footer", false);
    expect(off).toEqual({ christmas: { parts: { footer: false }, own: {} } });
    expect(isOn(off, "winter", "footer")).toBe(true);
    expect(switchPart(off, "christmas", "footer", true)).toEqual({});
  });

  it("do nothing once all they are part of is off: dawn and dusk are on Home and in the pictures of the other pages", () => {
    const withoutHome = switchPart({}, "winter", "home", false);
    expect([isIdle({}, "winter", "dusk"), isIdle(withoutHome, "winter", "hidden"), isIdle(withoutHome, "winter", "dusk")]).toEqual([false, true, false]);
    expect(isIdle(switchPart(withoutHome, "winter", "places", false), "winter", "dusk")).toBe(true);
    expect(isIdle(switchPart({}, "autumn", "home", false), "autumn", "dusk")).toBe(true);
  });

  it("name to the stylesheet only what the page itself makes ready for", () => {
    const themes = switchPart(switchPart({}, "megacity", "cards", false), "megacity", "home", false);
    expect(layoutOff(themes, "megacity")).toBe("home");
  });
});

describe("a theme's own options", () => {
  it("are as they come until they are set, and leave nothing behind when set back", () => {
    const heavy = setOption({}, "winter", "snow", "heavy");
    expect(ownOf("winter", { own: heavy.winter!.own }).snow).toBe("heavy");
    expect(ownOf("winter", { own: {} }).snow).toBe("normal");
    expect(setOption(heavy, "winter", "snow", "normal")).toEqual({});
  });

  it("fall back to how they come for a value they no longer have", () => {
    expect(ownOf("winter", { own: { snow: "blizzard", aurora: "yes" } })).toMatchObject({ snow: "normal", aurora: true });
  });

  it("go back together with the parts", () => {
    const themes = setOption(switchPart({}, "tiny", "air", false), "tiny", "board", "blue");
    expect(asItComes(themes, "tiny")).toEqual({});
  });
});
