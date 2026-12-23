// @vitest-environment jsdom
import { act, startTransition, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { LOADING_LINE_DELAY_MS, startWaiting } from "../../lib/navMotion";
import { useSlowPage } from "./useSlowPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const site = {} as { slowPage: string | null; go: (path: string, page: Promise<string>) => void };

/** Changes pages as the router does: says where to inside the transition that waits for the page. */
function Site() {
  const [, show] = useState("/");
  site.slowPage = useSlowPage();
  site.go = (path, page) =>
    startTransition(async () => {
      startWaiting(path);
      const arrived = await page;
      startTransition(() => show(arrived));
    });
  return null;
}

beforeEach(async () => {
  vi.useFakeTimers();
  window.scrollTo = vi.fn();
  root = createRoot(document.createElement("div"));
  await act(async () => root.render(<Site />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const after = (ms: number, path: string) => new Promise<string>((resolve) => setTimeout(() => resolve(path), ms));

it("says nothing of a page that comes soon", async () => {
  await act(async () => site.go("/wiki", after(LOADING_LINE_DELAY_MS - 50, "/wiki")));
  for (let waited = 0; waited < 2 * LOADING_LINE_DELAY_MS; waited += 50) {
    await pass(50);
    expect(site.slowPage).toBeNull();
  }
});

it("names a slow page until it is there, also when a redirect leads elsewhere", async () => {
  await act(async () => site.go("/old", after(1_000, "/new")));
  await pass(LOADING_LINE_DELAY_MS);
  expect(site.slowPage).toBe("/old");
  await pass(1_000);
  expect(site.slowPage).toBeNull();
});

it("follows a second press without showing the page that was left", async () => {
  await act(async () => site.go("/wiki", after(1_000, "/wiki")));
  await pass(LOADING_LINE_DELAY_MS);
  await act(async () => site.go("/series", after(1_000, "/series")));
  expect(site.slowPage).toBe("/series");
});
