import { expect, it, vi } from "vitest";
import { loadMermaid } from "./loadMermaid";

vi.mock("mermaid", () => ({ default: { startOnLoad: true } }));

it("does not let Mermaid draw by itself when the page finishes loading", async () => {
  expect((await loadMermaid()).startOnLoad).toBe(false);
});
