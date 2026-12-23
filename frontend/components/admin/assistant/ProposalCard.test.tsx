// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ToolCall } from "../../../lib/agent/wire";
import ProposalCard from "./ProposalCard";

// It asks the server what the change was based on; these are about the change.
vi.mock("./BasedOn", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const change: ToolCall = { id: "c1", tool: "docs.replace_text", args: { slug: "wal", quote: "old words", replacement: "their words" } };

function mount(call: ToolCall) {
  const onAllow = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  act(() => root.render(<ProposalCard call={call} asker={{ run: "r" }} onAllow={onAllow} onRefuse={vi.fn()} />));
  const press = (name: string) => act(() => [...host.querySelectorAll("button")].find((button) => button.textContent === name)?.click());
  const write = (text: string) =>
    act(() => {
      const field = host.querySelector("textarea");
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, text);
      field?.dispatchEvent(new Event("input", { bubbles: true }));
    });
  return { host, onAllow, press, write };
}

afterEach(() => document.body.replaceChildren());

describe("ProposalCard", () => {
  it("allows the change with the owner's words after Edit", () => {
    const { host, onAllow, press, write } = mount(change);
    press("Edit");
    expect(host.querySelector("textarea")?.value).toBe("their words");
    write("my words");
    press("Accept");
    expect(onAllow).toHaveBeenCalledWith("my words");
  });

  it("allows the change as it was suggested when the edit is dropped", () => {
    const { onAllow, press, write } = mount(change);
    press("Edit");
    write("my words");
    press("Keep its words");
    press("Accept");
    expect(onAllow).toHaveBeenCalledWith(undefined);
  });

  it("offers no Edit for a change that is not words", () => {
    const { host } = mount({ id: "c2", tool: "docs.set_status", args: { slug: "wal", status: "published" } });
    expect(host.textContent).not.toContain("Edit");
  });
});
