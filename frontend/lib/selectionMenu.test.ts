import { describe, expect, it } from "vitest";
import { arrangeActions, type SelectionAction } from "./selectionMenu";

const ids = (list: { id: SelectionAction }[]) => list.map((a) => a.id);
const all = (...order: SelectionAction[]) => order.map((id) => ({ id }));

describe("arrangeActions", () => {
  it("puts Highlight, Note, Ask and Quote in the bar and Link in the overflow", () => {
    const { bar, overflow } = arrangeActions(all("highlight", "note", "ask", "quote", "link"));
    expect(ids(bar)).toEqual(["highlight", "note", "ask", "quote"]);
    expect(ids(overflow)).toEqual(["link"]);
  });

  it("keeps the shared order whatever order the surface lists its actions in", () => {
    const { bar, overflow } = arrangeActions(all("link", "quote", "ask", "note", "highlight"));
    expect([...ids(bar), ...ids(overflow)]).toEqual(["highlight", "note", "ask", "quote", "link"]);
  });

  it("moves the next action up when Ask is not offered, so the bar has no gap", () => {
    const { bar, overflow } = arrangeActions(all("highlight", "note", "quote", "link"));
    expect(ids(bar)).toEqual(["highlight", "note", "quote", "link"]);
    expect(overflow).toEqual([]);
  });
});
