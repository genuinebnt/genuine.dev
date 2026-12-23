// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import BasedOn from "./BasedOn";

const server = vi.hoisted(() => ({ answer: vi.fn() }));
vi.mock("../../../lib/auth/session", () => ({ ownerFetch: server.answer }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const says = (sources: unknown) => ({ ok: true, json: async () => sources });
let host: HTMLElement;
let root: Root;
beforeEach(() => {
  server.answer.mockReset();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));
const press = () => act(async () => host.querySelector("button")?.click());

it("names each source once the line is opened, and asks up to when the suggestion was made", async () => {
  server.answer.mockResolvedValue(says([{ kind: "page", title: "WAL", url: "https://www.postgresql.org/docs/wal" }]));
  await act(async () => root.render(<BasedOn askers={[{ run: "opened", asked_at: "2026-12-23T03:00:00+00:00" }]} />));
  expect(server.answer.mock.calls[0][0]).toBe("/api/admin/agent/runs/opened/based-on?until=2026-12-23T03%3A00%3A00%2B00%3A00");
  expect(host.querySelector("ul")?.hidden).toBe(true);
  await press();
  expect(host.querySelector("ul")?.hidden).toBe(false);
  expect(host.querySelector("a")?.textContent).toBe("postgresql.org, “WAL”");
});

it("says when it could not find out, and tries again", async () => {
  server.answer.mockResolvedValueOnce({ ok: false, status: 500 });
  await act(async () => root.render(<BasedOn askers={[{ run: "failed" }]} />));
  expect(host.textContent).toContain("Couldn’t check");
  server.answer.mockResolvedValueOnce(says([{ kind: "earlier_answer" }]));
  await press();
  expect(host.textContent).toContain("an earlier answer");
});

it("draws nothing for a suggestion made from the owner's own words", async () => {
  server.answer.mockResolvedValue(says([]));
  await act(async () => root.render(<BasedOn askers={[{ run: "own" }]} />));
  expect(host.innerHTML).toBe("");
});
