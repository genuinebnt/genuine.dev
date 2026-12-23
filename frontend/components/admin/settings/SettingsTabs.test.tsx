// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SettingsTabs from "./SettingsTabs";
import { useArriveAtSetting } from "./useArriveAtSetting";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));
vi.mock("../../ui/ScrollStrip", () => ({ default: ({ children }: { children: unknown }) => children }));

function Key() {
  const [typed, setTyped] = useState("");
  return createElement("input", { id: "set-key", value: typed, onChange: (event: { target: { value: string } }) => setTyped(event.target.value) });
}

function Page() {
  useArriveAtSetting();
  return createElement(SettingsTabs, {
    label: "AI settings",
    tabs: [
      { id: "overview", label: "Overview", panel: createElement("p", null, "Spent") },
      { id: "models", label: "Models", panel: createElement(Key) },
    ],
  });
}

let root: Root;
const draw = async (address: string) => {
  window.history.replaceState(null, "", address);
  document.body.innerHTML = '<div id="page"></div>';
  root = createRoot(document.getElementById("page")!);
  await act(async () => root.render(createElement(Page)));
};
const openTab = () => document.querySelector('[role="tab"][aria-selected="true"]')?.textContent;
const press = (name: string) => act(async () => [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((tab) => tab.textContent === name)?.click());

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe("a settings page in tabs", () => {
  it("opens the tab in the address, or the first when it names none of them", async () => {
    await draw("/admin/settings/ai?tab=models");
    expect(openTab()).toBe("Models");
    await act(async () => root.unmount());
    await draw("/admin/settings/ai?tab=gone");
    expect(openTab()).toBe("Overview");
  });

  it("puts the chosen tab in the address and keeps what was typed in another", async () => {
    await draw("/admin/settings/ai?tab=models");
    const input = () => document.querySelector<HTMLInputElement>("#set-key")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), "sk-1");
      input().dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Overview");
    expect(window.location.search).toBe("?tab=overview");
    expect(input().closest('[role="tabpanel"]')).toHaveProperty("hidden", true);
    await press("Models");
    expect(input().value).toBe("sk-1");
  });

  it("opens the tab that holds the setting an address names, and goes to it", async () => {
    await draw("/admin/settings/ai#set-key");
    await act(async () => {});
    expect(openTab()).toBe("Models");
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toHaveProperty("id", "set-key");
  });
});
