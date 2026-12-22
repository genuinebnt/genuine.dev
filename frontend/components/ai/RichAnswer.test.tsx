// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Renderer } from "../../lib/editor/renderWasm";
import RichAnswer from "./RichAnswer";

const loadRenderer = vi.hoisted(() => vi.fn<() => Promise<Renderer>>());
vi.mock("../../lib/editor/renderWasm", () => ({ loadRenderer, rendererIfLoaded: () => null }));

const REPLY = "The **log** comes first.";
const renderer = { render: () => ({ html: "<p>The <strong>log</strong> comes first.</p>" }) } as unknown as Renderer;

let host: HTMLElement;
let root: Root;

async function draw() {
  await act(async () => root.render(<RichAnswer text={REPLY} streaming />));
}

describe("RichAnswer", () => {
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    root = createRoot(host);
  });
  afterEach(() => act(() => root.unmount()));

  it("waits without showing the Markdown source while the renderer loads", async () => {
    loadRenderer.mockReturnValue(new Promise(() => {}));
    await draw();
    expect(host.textContent).not.toContain("**");
    expect(host.querySelector('[role="status"]')).not.toBeNull();
  });

  it("draws the reply once the renderer is there", async () => {
    loadRenderer.mockResolvedValue(renderer);
    await draw();
    expect(host.querySelector("strong")?.textContent).toBe("log");
  });

  it("shows the reply as text when the renderer cannot load", async () => {
    loadRenderer.mockRejectedValue(new Error("offline"));
    await draw();
    expect(host.textContent).toContain(REPLY);
  });
});
