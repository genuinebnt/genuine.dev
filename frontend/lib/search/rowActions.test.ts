import { describe, expect, it } from "vitest";
import type { PaletteItem } from "./palette";
import { answerActions, matchingActions, pressed, rowActions, type RowContext } from "./rowActions";

const post: PaletteItem = {
  type: "doc",
  doc: { slug: "raft", kind: "post", href: "/writing/raft", title: "Raft", summary: null, reading_min: 3, date: null, topic: null, tags: [] },
  match: null,
  snippet: null,
};
const owner: RowContext = { signedIn: true, canAsk: true, insertable: false, pinned: false };
const reader: RowContext = { ...owner, signedIn: false, canAsk: false };
const ids = (item: PaletteItem, context: RowContext) => rowActions(item, context).map((action) => action.id);

const press = (over: Partial<Parameters<typeof pressed>[1]>) => ({ key: "", code: "", metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over });

describe("rowActions", () => {
  it("offers a reader nothing that changes the post or asks the assistant", () => {
    expect(ids(post, reader)).toEqual(["open", "new-tab", "copy-link", "pin"]);
    expect(ids(post, owner)).toEqual(["open", "new-tab", "ask", "edit", "copy-link", "pin", "unpublish"]);
  });

  it("offers no pin for a row that is not a place", () => {
    const heading: PaletteItem = { type: "command", command: { id: "h", section: "headings", label: "Part one", run: () => {} } };
    expect(ids(heading, owner)).toEqual(["run"]);
  });

  it("lets a card be opened or put away, and nothing else", () => {
    expect(ids({ type: "card", card: { id: "next", label: "Next up", title: "Raft", sub: "", href: "/admin/edit/raft" } }, owner)).toEqual(["open", "hide"]);
  });

  it("gives every action of a list its own keys", () => {
    for (const list of [rowActions(post, owner), answerActions({ insertable: true, goOnIn: "panel" })]) {
      const keys = list.flatMap((action) => action.keys ?? []);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe("pressed", () => {
  it("reads a letter by its place, since ⌥R types ® on a Mac", () => {
    expect(pressed("⌥R", press({ key: "®", code: "KeyR", altKey: true }))).toBe(true);
  });

  it("wants exactly the keys named", () => {
    expect(pressed("↵", press({ key: "Enter", metaKey: true }))).toBe(false);
    expect(pressed("⌘↵", press({ key: "Enter", ctrlKey: true }))).toBe(true);
    expect(pressed("⇧⌘C", press({ key: "c", code: "KeyC", metaKey: true }))).toBe(false);
  });
});

it("finds an action by any of its words, in any order", () => {
  expect(matchingActions(rowActions(post, owner), "tab new").map((action) => action.id)).toEqual(["new-tab"]);
});
