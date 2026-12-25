import { describe, expect, it } from "vitest";
import {
  CONTEXT_BUDGET_CHARS,
  applyChoice,
  filterCommands,
  meterText,
  parseMode,
  triggerAt,
} from "./composer";

describe("parseMode", () => {
  it("falls back to Edit for anything it does not know, so a stale value never grants more", () => {
    expect(parseMode("auto")).toBe("auto");
    expect(parseMode("ask")).toBe("ask");
    expect(parseMode("interview")).toBe("interview");
    expect(parseMode("publish")).toBe("edit");
    expect(parseMode(null)).toBe("edit");
  });
});

describe("triggerAt", () => {
  it("finds an @ typed after a space or at the start", () => {
    expect(triggerAt("Use @aba", 8)).toEqual({ kind: "mention", query: "aba", start: 4, end: 8 });
    expect(triggerAt("@", 1)).toEqual({ kind: "mention", query: "", start: 0, end: 1 });
  });

  it("goes on into a series and a part, and takes in the rest of a name the caret stands in", () => {
    expect(triggerAt("In @series/qu", 13)).toMatchObject({ query: "series/qu", start: 3, end: 13 });
    expect(triggerAt("Fix @queues#retries now", 12)).toEqual({ kind: "mention", query: "queues#", start: 4, end: 19 });
    // An @ put in front of a word asks for something new; the word stays.
    expect(triggerAt("Fix @retries", 5)).toMatchObject({ query: "", end: 5 });
  });

  it("ignores an @ inside a word, such as an email address", () => {
    expect(triggerAt("mail me@host", 12)).toBeNull();
  });

  it("opens commands only for a slash at the start of a line", () => {
    expect(triggerAt("/pl", 3)).toEqual({ kind: "command", query: "pl", start: 0, end: 3 });
    expect(triggerAt("hello\n/ex", 9)).toEqual({ kind: "command", query: "ex", start: 6, end: 9 });
    expect(triggerAt("and/or", 6)).toBeNull();
    expect(triggerAt("see https://x.dev/pa", 20)).toBeNull();
  });
});

describe("applyChoice", () => {
  it("replaces the trigger and puts the caret after the replacement", () => {
    const trigger = triggerAt("Use @ab here", 7);
    expect(trigger).not.toBeNull();
    expect(applyChoice("Use @ab here", trigger!, "@aba-bug ")).toEqual({ text: "Use @aba-bug here", caret: 13 });
  });
});

describe("filterCommands", () => {
  it("lists names that start with the query before names that only contain it", () => {
    const names = filterCommands("re").map((command) => command.name);
    expect(names[0]).toBe("review");
    expect(names).toContain("recap");
  });

  it("keeps the rest of the app back until something is typed, then finds it by any of its words", () => {
    const run = () => {};
    const app = [
      { name: "calendar", hint: "Go to Calendar", keywords: "schedule publishing", does: "call" as const, run },
      { name: "plan", hint: "Another plan", does: "call" as const, run },
    ];
    expect(filterCommands("", [], [], app).map(({ name }) => name)).not.toContain("calendar");
    expect(filterCommands("publishing-schedule", [], [], app).map(({ name }) => name)).toEqual(["calendar"]);
    // The chat's own `/plan` is the one that name means.
    expect(filterCommands("plan", [], [], app).filter(({ name }) => name === "plan")).toHaveLength(1);
  });
});

describe("meterText", () => {
  it("reads in thousands against the budget the server keeps", () => {
    expect(meterText(6_200)).toBe("6.2k of 20k");
    expect(meterText(480)).toBe("480 of 20k");
    expect(CONTEXT_BUDGET_CHARS).toBe(20_000);
  });
});
