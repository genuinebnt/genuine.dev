import { describe, expect, it } from "vitest";
import { capResetDate, CATALOGUE, modelProblem, refusalProblem, ruleProblem, say, sentence, undoRefusedProblem, waitingProblem, type Entry, type MessageId } from "./messages";

const entries = Object.entries(CATALOGUE) as [MessageId, Entry][];
// The words the board and §56 rule out: no blame, no exclamation marks, no shrugs.
const BANNED = /!|\boops\b|something went wrong|\bsorry\b|\byou failed\b|\binvalid\b/i;
const VERBS = ["Ask", "Check", "Edit", "Open", "Raise", "Redo", "Retry", "Review", "See", "Sign", "Start", "Stop", "Use"];

describe("the message catalogue", () => {
  it.each(entries)("%s says what happened, what it means and the next step", (_id, entry) => {
    expect(entry.what.trim()).not.toBe("");
    expect(entry.means.trim()).not.toBe("");
    expect(entry.next.label.trim()).not.toBe("");
    expect(entry.cause).toMatch(/^[a-z]+\.[a-z_]+$/);
  });

  it.each(entries)("%s is written in plain words, with no code on screen", (_id, entry) => {
    const onScreen = [entry.what, entry.means, entry.next.label, entry.also?.label ?? ""].join(" ").replace(/\{\w+\}/g, "");
    expect(onScreen).not.toMatch(BANNED);
    expect(onScreen).not.toMatch(/\w_\w|\b[45]\d\d\b|\b[a-z]+\.[a-z_]{3,}/);
  });

  it.each(entries)("%s names its buttons with a verb", (_id, entry) => {
    for (const button of [entry.next, entry.also]) if (button) expect(VERBS).toContain(button.label.split(" ")[0]);
  });
});

describe("say", () => {
  it("closes up a gap with nothing to fill it", () => {
    expect(say({ id: "daily_limit" }).means).toBe("Your message was not started.");
  });

  it("joins what happened and what it means into one line", () => {
    expect(sentence({ id: "model_refused" })).toBe("The model declined to answer this. Nothing was changed.");
  });

  it("does not end a server's own sentence twice", () => {
    expect(sentence({ id: "gave_up", vars: { reason: "Is the file there?" } })).toBe("It could not finish this. Is the file there?");
  });
});

describe("which message a failure gets", () => {
  it("names the model's failure by its class and keeps the class for Details", () => {
    expect(modelProblem("rate_limited")).toEqual({ id: "rate_limited", detail: "rate_limited" });
    expect(modelProblem("something_new").id).toBe("model_failed");
  });

  it("names a run that stopped itself by its rule", () => {
    expect(ruleProblem({ rule: "repeated_failure", tool: "docs.replace_text" }).vars?.tool).toBe("docs replace text");
    expect(ruleProblem({ rule: "something_new" }).id).toBe("stopped_early");
    expect(say(ruleProblem({ rule: "gave_up" })).means).toBe("It did not say why.");
  });

  it.each([
    [401, "no", "signed_out"],
    [429, "you have used today's runs; try again tomorrow", "daily_limit"],
    [429, "too many runs are going", "server_busy"],
    [503, "draining", "server_restarting"],
    [400, "the monthly AI budget has reached the cap", "cap_reached"],
    [400, "the assistant is switched off", "assistant_off"],
    [400, "no API key is saved for this model", "key_missing"],
    [400, "No small model is set up. Add one in Settings → AI.", "start_refused"],
  ])("reads a %i refusal saying “%s” as %s", (status, words, id) => {
    expect(refusalProblem(status, words).id).toBe(id);
  });

  it("writes the server's reason for refusing an undo as a sentence", () => {
    expect(say(undoRefusedProblem("that change was already taken back")).means).toBe("That change was already taken back.");
    expect(say(undoRefusedProblem("You edited it since.")).means).toBe("You edited it since.");
  });
});

describe("capResetDate", () => {
  it("is the first day of the next month, over the year's end too", () => {
    expect(capResetDate(new Date("2026-12-22T10:00:00Z"))).toBe("1 January");
    expect(capResetDate(new Date("2026-03-31T23:30:00Z"))).toBe("1 April");
  });
});

describe("waitingProblem", () => {
  it("counts down to the next try and never below one second", () => {
    const waiting = { why: "rate_limited" as const, ms: 20_000 };
    expect(say(waitingProblem(waiting, 5_000)).means).toContain("in 15 s");
    expect(say(waitingProblem(waiting, 25_000)).means).toContain("in 1 s");
    expect(waitingProblem({ why: "circuit_open", ms: 30_000 }, 0).id).toBe("circuit_open");
  });
});
