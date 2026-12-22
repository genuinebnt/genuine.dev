import { describe, expect, it } from "vitest";
import { actionsFor, starterActions } from "./actions";
import { ago, greeting, greetingName, welcomeKind } from "./welcome";

describe("greeting", () => {
  it("follows the hour", () => {
    expect([4, 5, 11, 12, 16, 17, 23].map(greeting)).toEqual(["Good evening", "Good morning", "Good morning", "Good afternoon", "Good afternoon", "Good evening", "Good evening"]);
  });
});

describe("greetingName", () => {
  it("reads a first name from a possessive or a domain-shaped site name", () => {
    expect(greetingName("Genuine's blog")).toBe("Genuine");
    expect(greetingName("genuine.dev")).toBe("Genuine");
    expect(greetingName("Genuine")).toBe("Genuine");
  });

  it("gives nothing for a site name that is not one", () => {
    expect(greetingName("Notes from the trenches")).toBeNull();
    expect(greetingName("")).toBeNull();
  });
});

describe("welcome", () => {
  it("has its own kind and three starters on Explore", () => {
    expect(welcomeKind("/graph")).toBe("explore");
    expect(welcomeKind("/discover")).toBe("explore");
    expect(welcomeKind("/guestbook")).toBe("other");
    expect(starterActions("/graph").map((action) => action.id)).toEqual(["missing-links", "thin-corners", "write-next"]);
  });

  it("offers three different starters with a hint and an icon on every kind of page", () => {
    for (const path of ["/", "/graph", "/admin", "/admin/analytics", "/admin/settings", "/admin/edit/x", "/writing/wal"]) {
      const starters = starterActions(path);
      expect(new Set(starters.map((action) => action.id)).size, path).toBe(3);
      expect(starters.every((action) => action.hint && action.icon), path).toBe(true);
    }
  });

  it("keeps the Explore starters in the page's quick actions too", () => {
    expect(actionsFor("/graph").map((action) => action.id)).toContain("missing-links");
  });

  it("says how long ago, and leaves older dates to the caller", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    expect(ago("2026-12-22T11:59:40Z", now)).toBe("now");
    expect(ago("2026-12-22T11:48:00Z", now)).toBe("12 min");
    expect(ago("2026-12-22T09:00:00Z", now)).toBe("3 h");
    expect(ago("2026-12-21T10:00:00Z", now)).toBe("yesterday");
    expect(ago("2026-12-10T10:00:00Z", now)).toBeNull();
  });
});
