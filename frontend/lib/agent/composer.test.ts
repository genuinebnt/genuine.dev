import { describe, expect, it } from "vitest";
import {
  CONTEXT_BUDGET_CHARS,
  applyChoice,
  filterCommands,
  menuStep,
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
    expect(triggerAt("Use @aba", 8)).toEqual({ kind: "mention", query: "aba", start: 4, end: 8, opens: false });
    expect(triggerAt("@", 1)).toEqual({ kind: "mention", query: "", start: 0, end: 1, opens: true });
  });

  it("goes on into a series and a part, and takes in the rest of a name the caret stands in", () => {
    expect(triggerAt("In @series/qu", 13)).toMatchObject({ query: "series/qu", start: 3, end: 13 });
    expect(triggerAt("Fix @queues#retries now", 12)).toEqual({ kind: "mention", query: "queues#", start: 4, end: 19, opens: false });
    // An @ put in front of a word asks for something new; the word stays.
    expect(triggerAt("Fix @retries", 5)).toMatchObject({ query: "", end: 5 });
  });

  it("ignores an @ inside a word, such as an email address", () => {
    expect(triggerAt("mail me@host", 12)).toBeNull();
  });

  it("finds a slash anywhere in a sentence, and says when it opens the message", () => {
    expect(triggerAt("/pl", 3)).toEqual({ kind: "slash", query: "pl", start: 0, end: 3, opens: true });
    expect(triggerAt("Show it as a /ch", 16)).toEqual({ kind: "slash", query: "ch", start: 13, end: 16, opens: false });
    expect(triggerAt("as a /chart now", 8)).toMatchObject({ query: "ch", end: 11 });
    expect(triggerAt("and/or", 6)).toBeNull();
    expect(triggerAt("see https://x.dev/pa", 20)).toBeNull();
  });
});

describe("menuStep", () => {
  it("moves in a grid of drawings and on to the lines under it", () => {
    const grid = { tiles: 8, columns: 5, rows: 3 };
    expect([menuStep("ArrowRight", 0, grid), menuStep("ArrowDown", 1, grid), menuStep("ArrowUp", 6, grid)]).toEqual([1, 6, 1]);
    // The last row is short: down from the end of the first goes to its end, then to the lines.
    expect([menuStep("ArrowDown", 4, grid), menuStep("ArrowDown", 7, grid), menuStep("ArrowUp", 8, grid)]).toEqual([7, 8, 7]);
    expect([menuStep("ArrowUp", 2, grid), menuStep("ArrowLeft", 0, grid), menuStep("ArrowDown", 10, grid), menuStep("ArrowRight", 9, grid)]).toEqual([2, 0, 10, null]);
  });

  it("goes round a list of lines and leaves the sideways keys to the text", () => {
    const list = { tiles: 0, columns: 1, rows: 3 };
    expect([menuStep("ArrowDown", 2, list), menuStep("ArrowUp", 0, list), menuStep("ArrowRight", 0, list)]).toEqual([0, 2, null]);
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
