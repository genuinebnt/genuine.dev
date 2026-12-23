// @vitest-environment jsdom
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import PaletteLauncher from "./PaletteLauncher";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const code = vi.hoisted(() => {
  let arrive = () => {};
  return { arrived: new Promise<void>((resolve) => (arrive = resolve)), arrive: () => arrive() };
});

vi.mock("./SearchPalette", async () => {
  await code.arrived;
  return {
    default: function Palette({ openedByLauncher, onMounted }: { openedByLauncher: boolean; onMounted: () => void }) {
      useEffect(onMounted, [onMounted]);
      return <p>{openedByLauncher ? "open" : "closed"}</p>;
    },
  };
});

let root: Root | null = null;
afterEach(() => act(() => root?.unmount()));

it("opens the palette that was asked for while its code was still on the way", async () => {
  vi.stubGlobal("requestIdleCallback", (run: () => void) => window.setTimeout(run));
  vi.stubGlobal("cancelIdleCallback", (id: number) => window.clearTimeout(id));
  const page = document.createElement("div");
  root = createRoot(page);
  await act(async () => root?.render(<PaletteLauncher />));
  await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

  await act(async () => window.dispatchEvent(new Event("open-cmdk")));
  code.arrive();

  await vi.waitFor(async () => {
    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));
    expect(page.textContent).toBe("open");
  });
});
