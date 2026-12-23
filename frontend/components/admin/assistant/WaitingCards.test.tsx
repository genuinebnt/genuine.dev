// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { ToolCall } from "../../../lib/agent/wire";
import WaitingCards from "./WaitingCards";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const edit = (id: string, slug = "wal"): ToolCall => ({ id, tool: "docs.replace_text", args: { slug, quote: id, replacement: `${id}!` } });
const theme: ToolCall = { id: "theme", tool: "settings.set_theme", args: { slug: "wal" } };
const show = (calls: ToolCall[]) =>
  act(() => root.render(<WaitingCards calls={calls} askedOf={(call) => ({ run: "r", call: call.id, tool: call.tool, args: call.args as Record<string, unknown> })} card={(call) => <i>card {call.id}</i>} onAnswer={async () => true} />));
const cards = () => [...host.querySelectorAll("i")].map((card) => card.textContent);
const buttons = () => [...host.querySelectorAll("button")].map((button) => button.textContent);

it("several changes for one post are one card, and the cards are one press away with Accept all", async () => {
  show([edit("a"), theme, edit("b"), edit("alone", "mvcc")]);
  expect(host.textContent).toContain("2 suggestions for “wal”");
  expect(cards()).toEqual(["card theme", "card alone"]);

  await act(async () => [...host.querySelectorAll("button")].find((button) => button.textContent === "Show one by one")?.click());

  expect(cards()).toEqual(["card a", "card theme", "card b", "card alone"]);
  expect(buttons()).toContain("Accept all 4");
});

it("a single change keeps its small card", () => {
  show([edit("a")]);
  expect(cards()).toEqual(["card a"]);
  expect(buttons()).toEqual([]);
});
