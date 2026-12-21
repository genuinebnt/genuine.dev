import { describe, expect, it } from "vitest";
import { atEnd } from "./followLog";

describe("following a log", () => {
  it("follows while the newest line is in view, with a little give", () => {
    expect(atEnd({ scrollTop: 740, clientHeight: 260, scrollHeight: 1000 })).toBe(true);
    expect(atEnd({ scrollTop: 720, clientHeight: 260, scrollHeight: 1000 })).toBe(true);
  });

  it("stops following once the reader scrolls up", () => {
    expect(atEnd({ scrollTop: 400, clientHeight: 260, scrollHeight: 1000 })).toBe(false);
  });
});
