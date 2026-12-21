import { describe, expect, it } from "vitest";
import { parseAdminHome, showsCard } from "./adminHome";

describe("parseAdminHome", () => {
  it("shows every card when nothing is stored or the value is unreadable", () => {
    expect(parseAdminHome(null)).toEqual({ phone: [], desktop: [] });
    expect(parseAdminHome("{oops")).toEqual({ phone: [], desktop: [] });
  });

  it("keeps the two device classes apart", () => {
    const prefs = parseAdminHome('{"phone":["insights","week"],"desktop":["numbers"]}');
    expect(showsCard(prefs, "phone", "insights")).toBe(false);
    expect(showsCard(prefs, "desktop", "insights")).toBe(true);
    expect(showsCard(prefs, "desktop", "numbers")).toBe(false);
  });

  it("drops cards a device never draws and names it does not know", () => {
    expect(parseAdminHome('{"phone":["numbers","gone"],"desktop":["week"]}')).toEqual({ phone: [], desktop: [] });
  });
});
