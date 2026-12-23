// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ToolCall } from "../../../lib/agent/wire";
import { typeWords } from "../../../lib/agent/reworded";
import AnswerAll from "./AnswerAll";
import ProposalCard from "./ProposalCard";

vi.mock("../../../lib/editor/rustTypes", () => ({
  lintMermaid: async (source: string) => (source.includes("broken") ? { ok: false, message: "Parse error" } : { ok: true }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const edit = (id: string): ToolCall => ({ id, tool: "docs.replace_text", args: { slug: "wal", quote: id, replacement: `${id}!` } });
const publish: ToolCall = { id: "publish", tool: "docs.set_status", args: { slug: "wal", status: "published" } };
const press = (label: string) => act(async () => [...host.querySelectorAll("button")].find((button) => button.textContent === label)?.click());

it("accepts the edits in the order they were asked and leaves publishing to its own button", async () => {
  const sent: string[] = [];
  act(() => root.render(<AnswerAll calls={[edit("a"), publish, edit("b")]} onAnswer={async (call) => sent.push(call.id) > 0} />));
  expect(host.textContent).toContain("1 more publishes, sends or deletes");
  await press("Accept all 2");
  expect(sent).toEqual(["a", "b"]);
});

it("stops at the first answer that does not arrive", async () => {
  const sent: string[] = [];
  act(() => root.render(<AnswerAll calls={["a", "b", "c"].map(edit)} onAnswer={async (call) => sent.push(call.id) < 2} />));
  await press("Accept all 3");
  expect(sent).toEqual(["a", "b"]);
});

it("is not offered for one change, nor when only one may be accepted with others", () => {
  act(() => root.render(<AnswerAll calls={[edit("a"), publish]} onAnswer={async () => true} />));
  expect(host.textContent).toBe("");
});

it("leaves out a change whose diagram cannot be read, which can still be rejected with the others", async () => {
  const drawing = (id: string, body: string): ToolCall => ({ id, tool: "docs.insert_block", args: { slug: "wal", directive: "mermaid", body } });
  const sent: string[] = [];
  await act(async () => root.render(<AnswerAll calls={[edit("a"), drawing("b", "graph broken"), drawing("c", "graph TD")]} onAnswer={async (call) => sent.push(call.id) > 0} />));
  expect(host.textContent).toContain("1 left out: its diagram cannot be read.");
  await press("Accept all 2");
  expect(sent).toEqual(["a", "c"]);
  await press("Reject all 3");
  expect(sent.slice(2)).toEqual(["a", "b", "c"]);
});

it("sends what the owner typed on a card, and leaves out the change with no words left", async () => {
  const calls = ["typed", "emptied", "untouched"].map(edit);
  const sent: unknown[] = [];
  act(() => root.render(<AnswerAll calls={calls} onAnswer={async (call, _, words) => sent.push([call.id, words]) > 0} />));
  act(() => typeWords(calls[0], "mine"));
  act(() => typeWords(calls[1], " "));
  await press("Accept all 2");
  expect(sent).toEqual([["typed", "mine"], ["untouched", undefined]]);
});

it("finds the typed words again on a card that comes back because its answer did not arrive", async () => {
  const card = <ProposalCard asker={{ run: "r" }} call={edit("back")} onAllow={() => undefined} onRefuse={() => undefined} />;
  act(() => root.render(card));
  await press("Edit");
  act(() => typeWords(edit("back"), "still mine"));
  act(() => root.render(null));
  act(() => root.render(card));
  expect(host.querySelector("textarea")?.value).toBe("still mine");
});
