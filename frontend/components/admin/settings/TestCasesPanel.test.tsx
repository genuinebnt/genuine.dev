// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { EvalCase } from "../../../lib/admin/evalCases";
import { TestCasesPanel } from "./TestCasesPanel";

const { cases, openAssistant } = vi.hoisted(() => ({ cases: vi.fn(), openAssistant: vi.fn() }));
vi.mock("../../../lib/admin/evalCases", async (original) => ({ ...(await original<object>()), adminEvalCases: cases, adminRunTests: async () => [] }));
const router = { push: () => undefined };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../lib/agent/dock", () => ({ openAssistant }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const about = (prompt: string, said_wrong: boolean): EvalCase => ({ id: prompt, cause: "", words: "", prompt, expectation: "", state: "proposed", said_wrong, created_at: "2026-12-24T10:00:00Z" });

it("offers only a question with a wrong answer to be asked again, and puts it in the box unsent", async () => {
  cases.mockResolvedValue([about("Write all of it", false), about("Which post is about Raft?", true)]);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(<TestCasesPanel />));

  const again = [...host.querySelectorAll("button")].filter((button) => button.textContent === "Ask it again");
  expect(again).toHaveLength(1);
  act(() => again[0].click());

  expect(openAssistant).toHaveBeenCalledWith({ draft: "Which post is about Raft?" });
  act(() => root.unmount());
});
