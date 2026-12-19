import { describe, expect, it } from "vitest";
import { changesOf, type JournalEntry } from "./journal";

function row(id: string, parent: string | null, before: string, after: string, state: "applied" | "undone" = "applied"): JournalEntry {
  return {
    id,
    run_id: "r1",
    actor: "assistant",
    tool: "docs.replace_text",
    target_kind: "document",
    target_id: "wal",
    before: { text: before },
    after: { text: after },
    state,
    parent_id: parent,
    created_at: "2026-12-20T00:00:00Z",
  };
}

describe("changesOf", () => {
  it("shows a fresh change as in effect, with Undo sent for its own row", () => {
    const [change] = changesOf([row("a", null, "protects commits", "keeps commits safe")]);
    expect(change).toMatchObject({ head: "a", inEffect: true, canUndo: true, slug: "wal" });
    expect(change.label).toBe("Changed “protects commits” to “keeps commits safe”");
  });

  it("follows the chain: after an undo the head is the inverse row and Redo is offered", () => {
    const rows = [row("a", null, "x", "y", "undone"), row("b", "a", "y", "x")];
    const [change] = changesOf(rows);
    expect(change).toMatchObject({ head: "b", inEffect: false });
  });

  it("puts the change back in effect after a redo, whatever order the rows arrive in", () => {
    const rows = [row("c", "b", "x", "y"), row("a", null, "x", "y", "undone"), row("b", "a", "y", "x", "undone")];
    const [change] = changesOf(rows);
    expect(change).toMatchObject({ head: "c", inEffect: true });
  });

  it("keeps one line per change, oldest first, and does not offer Undo for a deletion", () => {
    const changes = changesOf([row("a", null, "first", "1st"), row("b", null, " gone", "")]);
    expect(changes.map((change) => change.head)).toEqual(["a", "b"]);
    expect(changes[1].canUndo).toBe(false);
    expect(changes[1].label).toBe("Removed “gone”");
  });

  it("cuts a long passage in the label", () => {
    const [change] = changesOf([row("a", null, "w".repeat(200), "short")]);
    expect(change.label.length).toBeLessThan(90);
    expect(change.label).toContain("…");
  });
});
