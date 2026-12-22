import { afterEach, describe, expect, it } from "vitest";
import { contextOpen, pageContext, provideContext, restoreContext, setContextRemoved, type ContextItem } from "./context";

let leave: (() => void)[] = [];
const offer = (...items: ContextItem[]) => leave.push(provideContext(() => items));
const item = (id: string, text: string): ContextItem => ({ id, label: id, text: () => text, outside: () => false });

afterEach(() => {
  leave.forEach((off) => off());
  leave = [];
});

describe("pageContext", () => {
  it("sends what the page offers, in the order offered", () => {
    offer(item("draft:a", "The draft."), item("selection:1-2", "The words."));
    expect(pageContext()?.text).toBe("The draft.\n\nThe words.");
  });

  it("does not send a chip the owner removed, until it is put back", () => {
    offer(item("draft:a", "The draft."), item("selection:1-2", "The words."));
    setContextRemoved("draft:a", true);
    expect(pageContext()?.text).toBe("The words.");
    setContextRemoved("draft:a", false);
    expect(pageContext()?.text).toBe("The draft.\n\nThe words.");
  });

  it("puts back the chips an ask is about, and leaves the others removed", () => {
    offer(item("draft:a", "The draft."), item("selection:1-2", "The words."));
    setContextRemoved("draft:a", true);
    setContextRemoved("selection:1-2", true);
    restoreContext("draft:");
    expect(pageContext()?.text).toBe("The draft.");
  });

  it("is marked by one outside item, and not by one the owner removed", () => {
    offer(item("draft:a", "The draft."), { ...item("draft:gist", "Imported."), outside: () => true });
    expect(pageContext()?.outside).toBe(true);
    setContextRemoved("draft:gist", true);
    expect(pageContext()?.outside).toBe(false);
  });

  it("names the open post until its chip is removed", () => {
    offer(item("selection:1-2", "The words."), { ...item("draft:wal", "The draft."), open: { document: "wal" } });
    expect(contextOpen()).toEqual({ document: "wal" });
    setContextRemoved("draft:wal", true);
    expect(contextOpen()).toBeUndefined();
  });

  it("forgets the removals when the page is left", () => {
    offer(item("draft:a", "The draft."));
    setContextRemoved("draft:a", true);
    leave.pop()?.();
    offer(item("draft:a", "The draft."));
    expect(pageContext()?.text).toBe("The draft.");
  });
});
