// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const adminGetAiFeatures = vi.fn();
vi.mock("../admin/client", () => ({ adminGetAiFeatures: () => adminGetAiFeatures() }));

const agent = (on: boolean) => ({ features: [{ feature: "agent", on }] });
const signIn = () => {
  localStorage.setItem("owner-session-ends", String(Date.now() + 60_000));
  window.dispatchEvent(new Event("auth-change"));
};

let host: HTMLElement;
let root: Root;
let available: typeof import("./available");
const mount = () => act(async () => root.render(createElement(() => (available.useAssistantOn() ? "on" : "off"))));

beforeEach(async () => {
  vi.resetModules();
  localStorage.clear();
  adminGetAiFeatures.mockReset();
  available = await import("./available");
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

it("is on after signing in on a page that was opened signed out, and a visitor's browser never asks", async () => {
  adminGetAiFeatures.mockResolvedValue(agent(true));
  await mount();
  expect(host.textContent).toBe("off");
  expect(adminGetAiFeatures).not.toHaveBeenCalled();
  await act(async () => signIn());
  expect(host.textContent).toBe("on");
});

it("asks again after a question that failed", async () => {
  signIn();
  adminGetAiFeatures.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(agent(true));
  await mount();
  expect(host.textContent).toBe("off");
  await mount();
  expect(host.textContent).toBe("on");
});

it("follows the switch once it is saved", async () => {
  signIn();
  adminGetAiFeatures.mockResolvedValueOnce(agent(false)).mockResolvedValue(agent(true));
  await mount();
  expect(host.textContent).toBe("off");
  await act(() => available.refreshAssistantOn());
  expect(host.textContent).toBe("on");
});
