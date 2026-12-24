// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MemoryItem } from "../../../lib/agent/memory";
import { keepOneWording } from "../../../lib/agent/memoryCleanup";
import OneWording from "./OneWording";

const server = vi.hoisted(() => ({ answer: vi.fn() }));
vi.mock("../../../lib/auth/session", () => ({ ownerFetch: server.answer }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const note = (id: string, body: string): MemoryItem => ({ id, body, scope: "series", scope_ref: "wal", state: "approved", always: false, uses: 0, last_used_at: null, trashed_at: null, created_at: "2026-12-01T00:00:00Z", origin: null });
const group = { keep: note("new", "Short posts, one diagram"), redundant: [note("old", "Keep posts short")] };
const says = (body: unknown) => ({ ok: true, json: async () => body });

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  server.answer.mockReset();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));
const press = (label: string) => act(async () => [...host.querySelectorAll("button")].find((one) => one.textContent === label)?.click());

it("shows the wording for the owner to change, and hands it over only when they keep it", async () => {
  const onKeep = vi.fn();
  server.answer.mockResolvedValue(says({ available: true, wording: "Short posts with one diagram" }));
  await act(async () => root.render(<OneWording group={group} onKeep={onKeep} />));
  await press("Word them as one");
  expect(JSON.parse(server.answer.mock.calls[0][1].body)).toEqual({ notes: ["new", "old"] });
  expect(host.querySelector("textarea")?.value).toBe("Short posts with one diagram");
  expect(onKeep).not.toHaveBeenCalled();
  await press("Keep this wording");
  expect(onKeep).toHaveBeenCalledWith("Short posts with one diagram");
});

it("says so when there is no single wording, and leaves the notes alone", async () => {
  server.answer.mockResolvedValue(says({ available: true, wording: null }));
  await act(async () => root.render(<OneWording group={group} onKeep={vi.fn()} />));
  await press("Word them as one");
  expect(host.textContent).toContain("found no single wording");
  expect(server.answer).toHaveBeenCalledTimes(1);
});

it("keeps the new note before the old ones go to the Trash, and never bins a note that already had those words", async () => {
  server.answer.mockResolvedValueOnce(says({ id: "old", already: true })).mockResolvedValue({ ok: true });
  await keepOneWording(group, "Keep posts short");
  const [added, ...binned] = server.answer.mock.calls;
  expect(JSON.parse(added[1].body)).toEqual({ body: "Keep posts short", always: false, scope: "series", reference: "wal" });
  expect(binned.map(([path]) => path)).toEqual(["/api/admin/agent/memories/new"]);
});
