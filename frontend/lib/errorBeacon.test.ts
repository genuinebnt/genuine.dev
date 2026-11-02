import { describe, expect, it } from "vitest";
import { beaconBody } from "./errorBeacon";

describe("beaconBody", () => {
  it("carries the page path only and caps a long message", () => {
    const body = beaconBody(new Error("x".repeat(1000)), "render", "/writing/raft");
    expect(body.page).toBe("/writing/raft");
    expect(body.message).toHaveLength(300);
    expect(body.kind).toBe("render");
  });

  it("reports a thrown string and an empty message without crashing", () => {
    expect(beaconBody("boom", "window", "/").message).toBe("boom");
    expect(beaconBody(new Error(""), "promise", "/").message).toBe("Unknown error");
  });

  it("keeps a body well under the server's 8 KB limit", () => {
    const error = new Error("m".repeat(500));
    error.stack = "s".repeat(10_000);
    expect(JSON.stringify(beaconBody(error, "window", "/p".repeat(40))).length).toBeLessThan(8 * 1024);
  });
});
