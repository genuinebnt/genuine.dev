// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ErrorPage } from "../../../lib/admin/client";

/** Answers to the pages asked for, given by the test in the order it likes. */
const waiting = new Map<number, (page: ErrorPage) => void>();

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("../../../lib/admin/client", () => ({
  adminErrors: (offset: number) => new Promise<ErrorPage>((answer) => void waiting.set(offset, answer)),
}));

const { default: ErrorsPanel } = await import("./ErrorsPanel");

const pageFrom = (offset: number, total = 25): ErrorPage => ({
  total,
  page_size: 10,
  groups: Array.from({ length: Math.min(10, total - offset) }, (_, n) => ({
    fingerprint: `f${offset + n}`,
    source: "server",
    place: "GET /api/posts",
    message: `error ${offset + n + 1}`,
    count: 1,
    first_seen: "2026-12-24T01:00:00Z",
    last_seen: "2026-12-24T02:00:00Z",
    sample: {},
  })),
});
const answer = (offset: number, page = pageFrom(offset)) => act(async () => waiting.get(offset)?.(page));

let root: Root;
let box: HTMLElement;
const messages = () => [...box.querySelectorAll(".ox-row b")].map((row) => row.textContent);
const press = (name: string) =>
  act(async () => [...box.querySelectorAll<HTMLButtonElement>(".k-pg button")].find((button) => (button.getAttribute("aria-label") ?? button.textContent) === name)?.click());

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  waiting.clear();
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root.render(<ErrorsPanel />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  box.remove();
  vi.unstubAllGlobals();
});

it("shows ten errors at a time and says which of them these are", async () => {
  await answer(0);
  expect(messages()).toHaveLength(10);
  expect(box.textContent).toContain("1–10 of 25");

  await press("Next page");
  await answer(10);
  await press("3");
  await answer(20);
  expect(messages()).toEqual(["error 21", "error 22", "error 23", "error 24", "error 25"]);
  expect(box.textContent).toContain("21–25 of 25");
});

it("keeps to the page asked for last when an earlier answer comes late", async () => {
  await answer(0);
  await press("Next page");
  await press("3");
  await answer(20);
  await answer(10);
  expect(messages()[0]).toBe("error 21");
});

it("has no pages for a log that fits on one", async () => {
  await answer(0, pageFrom(0, 4));
  expect(messages()).toHaveLength(4);
  expect(box.querySelector(".k-pg")).toBeNull();
});
