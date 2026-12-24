// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { EditDoc } from "../../lib/admin/types";
import { useResolveElsewhere, type ElsewhereTake } from "./useResolveElsewhere";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A body as an import leaves it: its lines are wrapped by hand, and the editor writes each paragraph on one line. */
const STORED = "The log is written\nfirst.\n\nThen the\npage.\n\nLast words.";
const oneLine = (body: string) => body.replace(/([^\n])\n(?!\n)/g, "$1 ");

let root: Root | null = null;

afterEach(() => {
  act(() => root?.unmount());
  vi.unstubAllGlobals();
});

/** What the editor does when the assistant's change to `theirs` arrives while it holds `ours`. */
async function arriving(ours: string, theirs: string) {
  const doc = { title: "WAL", summary: "", body_markdown: theirs, metadata: {}, pending: { by_assistant: true } } as unknown as EditDoc;
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(doc), { status: 200 })));
  const took: ElsewhereTake[] = [];
  const conflicts: string[] = [];
  const synced = { current: { title: "WAL", summary: "", body: STORED } };
  const elsewhere = { version: "2", at: 0 } as never;
  function Probe() {
    useResolveElsewhere({
      slug: "wal",
      elsewhere,
      synced,
      current: () => ({ title: "WAL", summary: "", body: ours }),
      asWritten: oneLine,
      otherFieldsUnchanged: () => true,
      clean: () => ours === oneLine(STORED),
      take: (taking) => took.push(taking),
      markConflict: (by) => conflicts.push(by),
    });
    return null;
  }
  root = createRoot(document.createElement("div"));
  await act(async () => {
    root?.render(<Probe />);
    await new Promise((settled) => setTimeout(settled, 0));
  });
  return { took, conflicts };
}

describe("useResolveElsewhere", () => {
  it("takes a change in when nothing was typed, though the stored text is wrapped differently", async () => {
    const { took, conflicts } = await arriving(oneLine(STORED), STORED.replace("The log is", "The log is always"));

    expect(conflicts).toEqual([]);
    expect(took).toMatchObject([{ kind: "refresh", taken: 1, by: "the assistant" }]);
  });

  it("merges a change with typing in another paragraph of a wrapped text", async () => {
    const { took } = await arriving("The log is written first.\n\nThen the page.\n\nLast words, mine.", STORED.replace("The log is", "The log is always"));

    expect(took).toMatchObject([{ kind: "merged", parts: { body: "The log is always written first.\n\nThen the page.\n\nLast words, mine." } }]);
  });

  it("leaves the same paragraph to the owner", async () => {
    const { took, conflicts } = await arriving("The log is written second.\n\nThen the page.\n\nLast words.", STORED.replace("The log is", "The log is always"));

    expect(took).toEqual([]);
    expect(conflicts).toEqual(["the assistant"]);
  });
});
