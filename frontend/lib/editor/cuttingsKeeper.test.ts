import type { Node } from "@tiptap/pm/model";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CuttingBody } from "../admin/types";
import { CuttingsKeeper } from "./cuttingsKeeper";
import { h, p, testDoc, text } from "./testing";

const LOCK = "The first version of this used a spin lock and it was faster than I expected until threads outnumbered cores.";
const DUMMY = "Head always points at a node whose value has already been taken, so an empty queue still has one node.";
const full = testDoc([h(2, "The queue"), p(text(DUMMY)), p(text(LOCK))]);
const cut = testDoc([h(2, "The queue"), p(text(DUMMY))]);

let stored: [string, CuttingBody | null][];
let keeper: CuttingsKeeper;
const start = (doc: Node) => {
  stored = [];
  keeper = new CuttingsKeeper(doc, {
    markdownOf: (blocks) => blocks.map((block) => block.textContent).join("\n\n"),
    store: (id, body) => stored.push([id, body]),
    changed: vi.fn(),
  });
};
beforeEach(() => start(full));

describe("CuttingsKeeper", () => {
  it("stores a deleted paragraph, lets it go when it is undone, and keeps the same one again on redo", () => {
    keeper.settle(cut);
    const [{ id }] = keeper.list;
    keeper.settle(cut, full);
    expect(keeper.list).toEqual([]);
    keeper.settle(full, cut);
    expect(keeper.list.map((one) => one.id)).toEqual([id]);
    expect(stored.map(([sent, body]) => [sent, body?.markdown ?? null])).toEqual([[id, LOCK], [id, null], [id, LOCK]]);
  });

  it("lists words cut a second time once", () => {
    keeper.settle(cut);
    keeper.settle(full);
    keeper.settle(cut);
    expect(keeper.list).toMatchObject([{ preview: LOCK }]);
  });

  it("stores nothing for a deletion undone before the author paused", () => {
    keeper.settle(cut, full);
    expect(stored).toEqual([]);
  });

  it("keeps nothing when the page is replaced by another version", () => {
    keeper.rebase(cut);
    expect(keeper.list).toEqual([]);
  });

  it("does not bring back what the author deleted from the list", () => {
    keeper.settle(cut);
    const [{ id }] = keeper.list;
    keeper.setDeleted(id, true);
    keeper.settle(testDoc([h(2, "The queue"), p(text(`${DUMMY} And more.`))]));
    expect(keeper.list).toEqual([]);
    keeper.setDeleted(id, false);
    expect(keeper.list.map((one) => one.id)).toEqual([id]);
  });

  it("keeps the sentences an accepted cut drops, under the paragraph they came from", () => {
    const long = testDoc([h(2, "The queue"), p(text(`${DUMMY} ${LOCK}`))]);
    start(long);
    const from = long.child(0).nodeSize + 1;
    keeper.aboutToDrop(long, { from, to: from + long.child(1).content.size, text: DUMMY, origin: "Cut to 1,500" });
    keeper.rebase(cut);
    expect(keeper.list).toMatchObject([{ preview: LOCK, origin: "Cut to 1,500", section: "The queue", after: DUMMY.slice(0, 120) }]);
    keeper.rebase(long);
    expect(keeper.list).toEqual([]);
  });

  it("lets go of a loaded cutting whose words are on the page after all", () => {
    keeper.load([{ id: "a", markdown: LOCK, section: "The queue", after: DUMMY, origin: null, cut_at: "2026-12-21T10:00:00Z" }], (markdown) => [testDoc([p(text(markdown))]).child(0)]);
    expect(keeper.list).toEqual([]);
    expect(stored).toEqual([["a", null]]);
  });
});
