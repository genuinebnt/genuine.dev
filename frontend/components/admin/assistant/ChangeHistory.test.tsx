// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ChangedRun, JournalEntry } from "../../../lib/agent/journal";

const server = vi.hoisted(() => ({ rows: [] as JournalEntry[], edited: new Set<string>(), sent: [] as string[] }));
const runs = [
  { run: "b", thread: null, question: "Say it stronger", routine: null, changes: 1, last_at: "2026-12-24T14:12:00Z" },
  { run: "a", thread: null, question: "Shorten it", routine: null, changes: 2, last_at: "2026-12-24T14:09:00Z" },
] satisfies ChangedRun[];
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/assistant/changes", useRouter: () => ({ push: () => undefined }) }));
vi.mock("../../header/HeaderPlace", () => ({ HeaderPlace: () => null }));
vi.mock("../../../lib/agent/journal", async (original) => {
  const real = await original<typeof import("../../../lib/agent/journal")>();
  const undoChange = async (id: string) => {
    server.sent.push(id);
    if (server.edited.has(id)) throw new Error("you edited this passage since");
    const written = { ...server.rows.find((row) => row.id === id)!, id: `${id}'`, parent_id: id };
    server.rows = [...server.rows, written];
    return written;
  };
  return {
    ...real,
    listChangedRuns: async () => runs,
    listJournal: async (run: string) => server.rows.filter((row) => row.run_id === run),
    undoMany: (changes: Parameters<typeof real.undoMany>[0]) => real.undoMany(changes, undoChange),
  };
});
const { default: ChangeHistory } = await import("./ChangeHistory");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (id: string, run: string, at: string, before: string, after: string): JournalEntry => ({ id, run_id: run, actor: "assistant", tool: "docs.replace_text", target_kind: "document", target_id: "wal", before: { text: before }, after: { text: after }, state: "applied", parent_id: null, created_at: at });

let host: HTMLElement;
let root: Root;
beforeEach(async () => {
  server.rows = [
    row("a1", "a", "2026-12-24T14:08:00Z", "The length tells you nothing.", "Length says little."),
    row("a2", "a", "2026-12-24T14:09:00Z", "Old summary.", "New summary."),
    row("b1", "b", "2026-12-24T14:12:00Z", "Length says little.", "Length hides it."),
  ];
  server.edited = new Set(["a2"]);
  server.sent = [];
  host = document.createElement("div");
  root = createRoot(host);
  await act(async () => root.render(<ChangeHistory />));
});
afterEach(() => act(() => root.unmount()));

const buttons = () => [...host.querySelectorAll("button")];
const press = (text: string) => act(async () => buttons().find((button) => button.textContent === text)?.click());
const said = () => host.querySelector(".ag-bar")?.textContent;

it("takes the ticked answers back newest first, says what it left alone, and puts the rest back", async () => {
  await press("Shorten it");
  expect(said()).toContain("“Say it stronger” changed the same thing later");
  await press("Take it too");
  expect(said()).toContain("2 answers ticked");
  await press("Undo 3 changes");

  expect(server.sent).toEqual(["b1", "a2", "a1"]);
  expect(said()).toContain("2 changes undone");
  expect(host.querySelector(".e.cf")?.textContent).toContain("Left as it is: you edited this passage since");

  await press("Put them back");
  expect(server.sent.slice(3)).toEqual(["a1'", "b1'"]);
  expect(said()).toBeUndefined();
  expect(host.querySelectorAll(".undone")).toHaveLength(0);
});

it("names the later answer when its change was in the way", async () => {
  server.edited = new Set(["a1"]);
  await press("Shorten it");
  await press("Undo 2 changes");
  expect(host.querySelector(".e.cf")?.textContent).toContain("Left as it is: “Say it stronger” changed it later.");
});
