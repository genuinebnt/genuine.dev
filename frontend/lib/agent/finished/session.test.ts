import { expect, it } from "vitest";
import type { Finished } from "./read";
import { emptySession, isApplied, isShown, itemsOf, reduceSession, toApply, undecided, type Action, type Item, type Session } from "./session";

const item = (id: string, kind: Item["kind"]): Item => ({ id, kind, name: id, why: "", reason: "" });
const run = (actions: Action[], from: Session = emptySession) => actions.reduce(reduceSession, from);
const opened = run([{ t: "read", items: [item("spell", "small"), item("fact", "look"), item("link", "small"), item("draw", "look")] }]);
const ids = (items: Item[]) => items.map((one) => one.id);

it("small fixes start kept and the rest waits, shown in the text but never sent", () => {
  expect(opened.selected).toBe("fact");
  expect(isShown(opened, "fact")).toBe(true);
  expect(ids(undecided(opened))).toEqual(["fact", "draw"]);
  expect(ids(toApply(opened, []))).toEqual(["spell", "link"]);
});

it("an answer goes on to the next one that waits, round the end, and stays on the last", () => {
  const second = run([{ t: "select", id: "draw" }, { t: "keep", id: "draw", keep: false }], opened);
  expect(second.selected).toBe("fact");
  expect(isShown(second, "draw")).toBe(false);

  expect(run([{ t: "keep", id: "fact", keep: true }], second).selected).toBe("fact");
});

it("one that is not in the text is not sent, whatever its tick says", () => {
  expect(ids(toApply(opened, [{ change: "link", touches: "spell" }]))).toEqual(["spell"]);
});

it("after Apply the text shows what was made, and taking all of it back goes back to choosing", () => {
  const made = run([{ t: "outcome", ids: ["spell"], outcome: { state: "made", head: "j1", inEffect: true, canUndo: true } }], opened);
  expect(isApplied(made)).toBe(true);
  expect([isShown(made, "spell"), isShown(made, "link"), isShown(made, "fact")]).toEqual([true, false, false]);
  expect(ids(toApply(made, []))).toEqual(["link"]);

  const undone = run([{ t: "outcome", ids: ["spell"], outcome: { state: "made", head: "j2", inEffect: false, canUndo: true } }], made);
  expect(isApplied(undone)).toBe(false);
  expect(ids(toApply(undone, []))).toEqual(["spell", "link"]);
});

it("a suggestion that comes later joins the list and one answered elsewhere leaves it", () => {
  const later = run([{ t: "read", items: [item("spell", "look"), item("new", "look")] }, { t: "gone", ids: ["fact"] }], opened);

  expect(ids(later.items)).toEqual(["spell", "link", "draw", "new"]);
  expect(later.keep.spell).toBe(true);
  expect(later.selected).toBe("spell");
});

it("the list follows the post from top to bottom, and a doubted fix is not a small one", () => {
  const at = (change: string, from: number) => ({ change, part: "body" as const, was: "promiss", now: "promise", spelling: true, from, to: from + 7 });
  const finished: Finished = { title: "", summary: "", tags: [], body: "", places: [at("b", 3), at("c", 40)], apart: [{ change: "a", touches: "b" }] };
  const call = (id: string, doubted = false) => ({ id, tool: "docs.replace_text", args: { slug: "wal", quote: "promiss", replacement: "promise" }, doubted });

  const items = itemsOf([call("a"), call("c", true), call("b")], finished);

  expect(items.map(({ id, kind }) => [id, kind])).toEqual([["b", "small"], ["c", "look"], ["a", "look"]]);
});
