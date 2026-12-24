// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import { forgetClosedCards } from "../../../lib/agent/closed";
import { getToasts } from "../../../lib/toast";
import Closable from "./Closable";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  forgetClosedCards();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

it("a card that leaves no line when it is closed comes back with the toast's Undo", async () => {
  act(() => root.render(<Closable name="notice">a notice</Closable>));
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Close"]')?.click());
  expect(host.textContent).toBe("");

  await act(async () => getToasts().at(-1)?.action?.run());
  expect(host.textContent).toContain("a notice");
});
