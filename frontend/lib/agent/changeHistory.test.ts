import { expect, it } from "vitest";
import { alsoNeeded, byDay, tickedChanges, type ChangesByRun } from "./changeHistory";
import { changesOf, type ChangedRun, type JournalEntry } from "./journal";

const made = (id: string, at: string, before: string, after: string, target = "wal") =>
  changesOf([{ id, run_id: id, actor: "assistant", tool: "docs.replace_text", target_kind: "document", target_id: target, before: { text: before }, after: { text: after }, state: "applied", parent_id: null, created_at: at } satisfies JournalEntry]);

const CHANGES: ChangesByRun = {
  shorten: made("shorten", "2026-12-24T14:09:00Z", "The length tells you nothing.", "Length says little."),
  stronger: made("stronger", "2026-12-24T14:12:00Z", "Length says little.", "Length hides the problem."),
  other: made("other", "2026-12-24T14:20:00Z", "Length says little.", "Length lies.", "another-post"),
};

it("asks for the later answer that changed the same words, and only while it is not ticked", () => {
  expect(alsoNeeded(new Set(["shorten"]), CHANGES)).toBe("stronger");
  expect(alsoNeeded(new Set(["shorten", "stronger"]), CHANGES)).toBeNull();
  expect(alsoNeeded(new Set(["stronger"]), CHANGES)).toBeNull();
});

it("does not ask for a later change that was already taken back", () => {
  const undone = { ...CHANGES, stronger: CHANGES.stronger.map((change) => ({ ...change, inEffect: false })) };
  expect(alsoNeeded(new Set(["shorten"]), undone)).toBeNull();
});

it("lists what is ticked oldest first, whatever order it was ticked in", () => {
  expect(tickedChanges(new Set(["stronger", "shorten"]), CHANGES).map((change) => change.head)).toEqual(["shorten", "stronger"]);
});

it("groups the runs by the day of their last change", () => {
  const run = (id: string, last_at: string): ChangedRun => ({ run: id, thread: null, question: id, routine: null, changes: 1, last_at });
  const now = new Date(2026, 11, 24, 15);
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  const days = byDay([run("a", at(24, 14)), run("b", at(24, 1)), run("c", at(23, 23)), run("d", at(20, 9))], now);
  expect(days.map((day) => [day.label, day.runs.length])).toEqual([["Today", 2], ["Yesterday", 1], ["20 Dec", 1]]);
});
