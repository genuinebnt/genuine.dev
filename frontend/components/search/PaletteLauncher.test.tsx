// @vitest-environment jsdom
import { act, useLayoutEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

interface PaletteProps {
  openedByLauncher: boolean;
  onListening: (listening: boolean) => void;
}

const script = vi.hoisted(() => ({ arrived: false }));
vi.mock("next/dynamic", () => ({
  default: () =>
    function Palette({ openedByLauncher, onListening }: PaletteProps) {
      const { arrived } = script;
      useLayoutEffect(() => {
        if (arrived) onListening?.(true);
      }, [arrived, onListening]);
      return arrived ? <p>{openedByLauncher ? "open" : "closed"}</p> : null;
    },
}));

import PaletteLauncher from "./PaletteLauncher";

let host: HTMLElement;
let root: Root;

const waitUntilIdle = () => act(() => void vi.advanceTimersByTime(3000));

function pressCommandK(): boolean {
  const event = new KeyboardEvent("keydown", { key: "k", ctrlKey: true, cancelable: true });
  act(() => void window.dispatchEvent(event));
  return event.defaultPrevented;
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  script.arrived = false;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(<PaletteLauncher />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

it("opens the palette for a ⌘K pressed while its script is on the way", () => {
  waitUntilIdle();
  pressCommandK();
  script.arrived = true;
  act(() => root.render(<PaletteLauncher />));
  expect(host.textContent).toBe("open");
});

it("leaves ⌘K to the palette once that listens", () => {
  script.arrived = true;
  waitUntilIdle();
  expect(host.textContent).toBe("closed");
  expect(pressCommandK()).toBe(false);
});
