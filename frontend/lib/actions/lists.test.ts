import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listInWords, registerList, type PageList } from "./lists";
import { runAgentAction } from "./registry";
import { registerSurface } from "./surfaces";

const releases: (() => void)[] = [];
beforeEach(() => void releases.push(registerSurface("page", () => ({ navigate: vi.fn(), read: () => ({ pathname: "/admin", title: "Library", selection: "", text: "", outside: true }) }))));
afterEach(() => releases.splice(0).forEach((release) => release()));

const library = (over: Partial<PageList> = {}): PageList => ({
  id: "library",
  label: "documents",
  filters: [
    { id: "search", label: "Search", value: "", cleared: "", set: vi.fn() },
    { id: "status", label: "Status", value: "all", cleared: "all", choices: [{ value: "all", label: "All" }, { value: "draft", label: "Drafts" }], set: vi.fn() },
  ],
  rows: [{ id: "btree", title: "B-trees" }, { id: "raft", title: "Raft" }],
  total: 9,
  ticks: { ticked: ["raft"], set: vi.fn() },
  ...over,
});
const open = (list: PageList) => {
  releases.push(registerList(() => list));
  return list;
};

describe("the assistant on a page with a list", () => {
  it("is told the filters with their choices, the rows and which are ticked", () => {
    expect(listInWords(library())).toMatchObject({
      list: "library",
      filters: [{ filter: "search" }, { filter: "status", value: "all", choices: ["all", "draft"] }],
      rows: [{ id: "btree", ticked: false }, { id: "raft", ticked: true }],
      matching: 9,
    });
  });

  it("sets a filter to one of its choices, and an empty value clears it", () => {
    const list = open(library());
    expect(runAgentAction("ui.set_filter", { filter: "status", value: "draft" })).toMatchObject({ ok: true });
    expect(runAgentAction("ui.set_filter", { filter: "status", value: "" })).toMatchObject({ ok: true });
    expect(vi.mocked(list.filters[1].set).mock.calls).toEqual([["draft"], ["all"]]);
  });

  it("refuses a value the filter does not have, and says which it has", () => {
    const list = open(library());
    expect(runAgentAction("ui.set_filter", { filter: "status", value: "gone" })).toEqual({ ok: false, message: "Status is one of all, draft." });
    expect(list.filters[1].set).not.toHaveBeenCalled();
  });

  it("ticks rows on screen in place of the ticked ones, and none when one of them is not there", () => {
    const list = open(library());
    expect(runAgentAction("ui.select_rows", { rows: ["btree", "unseen"] })).toMatchObject({ ok: false });
    expect(list.ticks!.set).not.toHaveBeenCalled();
    expect(runAgentAction("ui.select_rows", { rows: ["btree"] })).toMatchObject({ ok: true });
    expect(list.ticks!.set).toHaveBeenCalledWith(["btree"]);
  });

  it("asks which list is meant when the page has two", () => {
    open(library());
    const ideas = open(library({ id: "ideas" }));
    expect(runAgentAction("ui.select_rows", { rows: [] })).toEqual({ ok: false, message: "Say which list: library, ideas." });
    runAgentAction("ui.select_rows", { list: "ideas", rows: [] });
    expect(ideas.ticks!.set).toHaveBeenCalledWith([]);
  });

  it("says so on a page with no list", () => {
    expect(runAgentAction("ui.set_filter", { filter: "status", value: "" })).toMatchObject({ ok: false });
  });
});
