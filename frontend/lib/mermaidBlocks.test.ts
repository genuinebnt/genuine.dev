// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadMermaid } from "./loadMermaid";
import { chartsDrawn, drawMermaid } from "./mermaidBlocks";

vi.mock("./loadMermaid", () => ({ loadMermaid: vi.fn() }));

const missing = Object.assign(new Error("Failed to load chunk"), { name: "ChunkLoadError" });
const render = vi.fn();

function pageWithChart(): HTMLElement {
  const page = document.createElement("div");
  page.innerHTML = '<div class="mermaid-wrap"><div class="fig-strip"><pre class="mermaid">graph LR</pre></div></div>';
  document.body.replaceChildren(page);
  return page;
}

async function finished() {
  await vi.runAllTimersAsync();
  await chartsDrawn();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  Object.defineProperty(document, "fonts", { configurable: true, value: { load: () => Promise.resolve([]) } });
  render.mockReset().mockResolvedValue({ svg: "<i>drawn</i>" });
  vi.mocked(loadMermaid).mockReset().mockResolvedValue({ initialize: vi.fn(), render } as never);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("draws the next page's charts after a page where Mermaid did not load", async () => {
  vi.mocked(loadMermaid).mockRejectedValue(missing);
  drawMermaid(pageWithChart());
  await finished();
  vi.mocked(loadMermaid).mockResolvedValue({ initialize: vi.fn(), render } as never);

  const next = pageWithChart();
  drawMermaid(next);
  await finished();

  expect(next.querySelector("pre")?.textContent).toBe("drawn");
});

it("says that a chart did not load, and draws it when asked again", async () => {
  render.mockRejectedValue(missing);
  const page = pageWithChart();
  drawMermaid(page);
  await finished();
  expect(page.textContent).toContain("This diagram did not load.");
  render.mockResolvedValue({ svg: "<i>drawn</i>" });

  page.querySelector("button")?.click();
  await finished();

  expect(page.querySelector(".fig-strip")?.textContent).toBe("drawn");
});

it("shows what was written when the chart has a mistake in it", async () => {
  render.mockRejectedValue(new Error("Parse error on line 1"));
  const page = pageWithChart();
  drawMermaid(page);
  await finished();

  expect(page.querySelector("pre")?.dataset.asWritten).toBe("");
  expect(page.querySelector(".fig-missed")).toBeNull();
});

it("draws a chart far down the page when the browser never calls an idle callback", async () => {
  vi.stubGlobal("requestIdleCallback", vi.fn());
  vi.stubGlobal("cancelIdleCallback", vi.fn());
  const page = pageWithChart();
  vi.spyOn(page.querySelector("pre")!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 9000, 300, 200));
  drawMermaid(page);
  await finished();

  expect(page.querySelector("pre")?.textContent).toBe("drawn");
});
