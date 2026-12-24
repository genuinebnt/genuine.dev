// @vitest-environment jsdom
import { act, useLayoutEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

interface PaletteProps {
  openedByLauncher: boolean;
  typedEarly: () => string;
  onListening: (listening: boolean) => void;
}

const script = vi.hoisted(() => ({ arrived: false }));
vi.mock("next/dynamic", () => ({
  default: () =>
    function Palette({ openedByLauncher, typedEarly, onListening }: PaletteProps) {
      const { arrived } = script;
      const [typed, setTyped] = useState("");
      useLayoutEffect(() => {
        if (!arrived) return;
        onListening(true);
        setTyped(typedEarly());
      }, [arrived, typedEarly, onListening]);
      return arrived ? <p>{openedByLauncher ? `open ${typed}`.trim() : "closed"}</p> : null;
    },
}));

import PaletteLauncher from "./PaletteLauncher";

let host: HTMLElement;
let root: Root;

const waitUntilIdle = () => act(() => void vi.advanceTimersByTime(3000));

function press(key: string, ctrlKey = false): boolean {
  const event = new KeyboardEvent("keydown", { key, ctrlKey, cancelable: true });
  act(() => void window.dispatchEvent(event));
  return event.defaultPrevented;
}

const pressCommandK = () => press("k", true);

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

it("ends the ⌘K that opens the palette, which may already be there to take it as a second one", () => {
  const palette = vi.fn();
  window.addEventListener("keydown", palette);
  pressCommandK();
  window.removeEventListener("keydown", palette);
  expect(palette).not.toHaveBeenCalled();
});

it("leaves ⌘K to the palette once that listens", () => {
  script.arrived = true;
  waitUntilIdle();
  expect(host.textContent).toBe("closed");
  expect(pressCommandK()).toBe(false);
});

it("hands the palette the letters typed while its script was on the way, and keeps them from the page", () => {
  const themeSwitch = vi.fn();
  window.addEventListener("keydown", themeSwitch);
  pressCommandK();
  themeSwitch.mockClear();
  for (const key of "tcp") press(key);
  script.arrived = true;
  act(() => root.render(<PaletteLauncher />));
  window.removeEventListener("keydown", themeSwitch);
  expect(host.textContent).toBe("open tcp");
  expect(themeSwitch).not.toHaveBeenCalled();
});

it("calls the search off on Escape while its script is on the way", () => {
  pressCommandK();
  press("Escape");
  expect(press("t")).toBe(false);
  script.arrived = true;
  act(() => root.render(<PaletteLauncher />));
  expect(host.textContent).toBe("closed");
});
