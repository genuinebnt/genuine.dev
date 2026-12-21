import { describe, expect, it } from "vitest";
import { NOT_NOW_DAYS, parsePromptAnswer, promptHidden } from "./subscribePrompt";

const DAY_MS = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 21);

describe("promptHidden", () => {
  it("shows the card to a reader who has not answered", () => {
    expect(promptHidden(null, now)).toBe(false);
  });
  it("hides it for good once the reader is a subscriber", () => {
    expect(promptHidden({ kind: "subscribed" }, now)).toBe(true);
  });
  it("hides it just under 30 days after Not now", () => {
    expect(promptHidden({ kind: "not-now", at: now - (NOT_NOW_DAYS * DAY_MS - 1) }, now)).toBe(true);
  });
  it("brings it back at 30 days after Not now", () => {
    expect(promptHidden({ kind: "not-now", at: now - NOT_NOW_DAYS * DAY_MS }, now)).toBe(false);
  });
  it("does not trust a Not now from the future", () => {
    expect(promptHidden({ kind: "not-now", at: now + DAY_MS }, now)).toBe(false);
  });
});

describe("parsePromptAnswer", () => {
  it("reads what it stores", () => {
    expect(parsePromptAnswer('{"kind":"not-now","at":5}')).toEqual({ kind: "not-now", at: 5 });
    expect(parsePromptAnswer('{"kind":"subscribed"}')).toEqual({ kind: "subscribed" });
  });
  it("ignores the old plain 'hidden' value and anything malformed", () => {
    expect(parsePromptAnswer("hidden")).toBeNull();
    expect(parsePromptAnswer('{"kind":"not-now"}')).toBeNull();
    expect(parsePromptAnswer("null")).toBeNull();
    expect(parsePromptAnswer(null)).toBeNull();
  });
});
