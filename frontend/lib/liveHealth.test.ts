import { describe, expect, it } from "vitest";
import { formatMs, healthTone } from "./liveHealth";

describe("live health", () => {
  it("calls a layer slow only past its own limit", () => {
    expect(healthTone("database", 90)).toBe("ok");
    expect(healthTone("database", 150)).toBe("slow");
    expect(healthTone("site", 150)).toBe("ok");
  });

  it("shows a dash and no tone where nothing answered", () => {
    expect(healthTone("site", null)).toBe("none");
    expect(formatMs(null)).toBe("–");
    expect(formatMs(40.6)).toBe("41 ms");
  });
});
