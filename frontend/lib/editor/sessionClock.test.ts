import { describe, expect, it } from "vitest";
import { tokenExpiry } from "../auth/tokenExpiry";
import { WARN_BEFORE_MS, endingSentence, keptSentence, sessionPhase } from "./sessionClock";

const NOW = 1_800_000_000_000;

describe("session phase", () => {
  it("is quiet until five minutes before the end", () => {
    expect(sessionPhase(NOW + WARN_BEFORE_MS + 1_000, NOW)).toEqual({ kind: "open" });
  });

  it("warns inside the last five minutes and rounds the minutes up", () => {
    expect(sessionPhase(NOW + WARN_BEFORE_MS, NOW)).toEqual({ kind: "ending", minutes: 5 });
    expect(sessionPhase(NOW + 61_000, NOW)).toEqual({ kind: "ending", minutes: 2 });
    expect(sessionPhase(NOW + 1_000, NOW)).toEqual({ kind: "ending", minutes: 1 });
  });

  it("has ended at the token's end and after it", () => {
    expect(sessionPhase(NOW, NOW)).toEqual({ kind: "ended" });
    expect(sessionPhase(NOW - 5_000, NOW)).toEqual({ kind: "ended" });
  });

  it("leaves a token it cannot read to the server", () => {
    expect(sessionPhase(null, NOW)).toEqual({ kind: "open" });
  });
});

describe("session words", () => {
  it("speaks of one minute in the singular", () => {
    expect(endingSentence(5)).toBe("Signed in for 5 more minutes");
    expect(endingSentence(1)).toBe("Signed in for 1 more minute");
  });

  it("says what is kept, with the saved time or that nothing is saved yet", () => {
    expect(keptSentence(1240, null)).toBe("Your draft is kept: 1,240 words, not saved yet");
    expect(keptSentence(1240, new Date(2026, 11, 20, 14, 2).getTime())).toBe("Your draft is kept: 1,240 words, saved 14:02");
  });
});

describe("token expiry", () => {
  const token = (payload: object) => `h.${btoa(JSON.stringify(payload)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_")}.s`;

  it("reads the end from the token's exp claim, in milliseconds", () => {
    expect(tokenExpiry(token({ sub: "x", exp: 1_800_000_000 }))).toBe(1_800_000_000_000);
  });

  it("is null for no token, junk, or a token without an end", () => {
    expect(tokenExpiry(null)).toBeNull();
    expect(tokenExpiry("not-a-token")).toBeNull();
    expect(tokenExpiry(token({ sub: "x" }))).toBeNull();
  });
});
