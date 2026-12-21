import { describe, expect, it } from "vitest";
import { deviceLine, type SignedInDevice } from "./sessions";

const base: SignedInDevice = {
  id: "1",
  method: "passkey",
  user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0 Safari/537.36",
  network: "203.0.113.x",
  created_at: "2026-12-20T10:00:00Z",
  last_seen_at: "2026-12-21T10:00:00Z",
  current: false,
};

describe("signed-in devices", () => {
  it("describes a device by browser, system, how it signed in and its network", () => {
    expect(deviceLine(base)).toBe("Chrome on Mac · passkey · 203.0.113.x");
  });

  it("leaves out a network the proxy did not name", () => {
    expect(deviceLine({ ...base, method: "earlier", network: "unknown" })).toBe("Chrome on Mac · earlier sign-in");
  });
});
