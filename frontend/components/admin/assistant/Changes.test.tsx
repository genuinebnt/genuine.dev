// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { JournalEntry } from "../../../lib/agent/journal";
import { getToasts } from "../../../lib/toast";

const server = vi.hoisted(() => ({ rows: [] as JournalEntry[] }));
vi.mock("../../../lib/agent/journal", async (original) => ({
  ...(await original<typeof import("../../../lib/agent/journal")>()),
  listJournal: async () => server.rows,
  undoChange: async (id: string) => {
    const taken = server.rows.find((row) => row.id === id)!;
    const written = { ...taken, id: `${id}'`, parent_id: id };
    server.rows = [...server.rows, written];
    return written;
  },
}));
const { default: Changes } = await import("./Changes");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  server.rows = [
    { id: "e", run_id: "r", call_id: "c", actor: "assistant", tool: "docs.replace_text", target_kind: "document", target_id: "wal", before: { text: "Old." }, after: { text: "New." }, state: "applied", parent_id: null, created_at: "2026-12-24T10:00:00Z" } as JournalEntry,
  ];
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const press = (text: string) => act(async () => [...host.querySelectorAll("button")].find((button) => button.textContent === text)?.click());

it("undo and redo show in the list and are said aloud, with no toast over the page", async () => {
  await act(async () => root.render(<Changes runs={["r"]} />));

  await press("Undo");
  expect(host.querySelector(".undone")).not.toBeNull();
  expect(host.querySelector("[role=status]")?.textContent).toMatch(/^Undone: /);

  await press("Redo");
  expect(host.querySelector(".undone")).toBeNull();
  expect(host.querySelector("[role=status]")?.textContent).toMatch(/^Made again: /);
  expect(getToasts()).toEqual([]);
});
