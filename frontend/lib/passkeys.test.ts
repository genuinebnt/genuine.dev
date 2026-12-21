import { describe, expect, it } from "vitest";
import { deviceName, fromBase64Url, toBase64Url } from "./passkeys";

describe("passkeys", () => {
  it("round-trips bytes through unpadded base64url", () => {
    const bytes = new Uint8Array([251, 255, 254, 0, 1, 2, 3]);
    const text = toBase64Url(bytes);
    expect(text).not.toMatch(/[+/=]/);
    expect(Array.from(fromBase64Url(text))).toEqual(Array.from(bytes));
  });

  it("names a device by browser and system, Edge and Chrome apart", () => {
    expect(deviceName("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15")).toBe("Safari on Mac");
    expect(deviceName("Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36 Edg/120.0")).toBe("Edge on Windows");
    expect(deviceName("Mozilla/5.0 (Linux; Android 14) Chrome/120.0 Mobile Safari/537.36")).toBe("Chrome on Android");
  });
});
