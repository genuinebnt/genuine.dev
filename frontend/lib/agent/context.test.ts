import { afterEach, describe, expect, it } from "vitest";
import { contextText, provideContext, restoreContext, setContextRemoved, type ContextItem } from "./context";

let leave: (() => void)[] = [];
const offer = (...items: ContextItem[]) => leave.push(provideContext(() => items));
const item = (id: string, text: string): ContextItem => ({ id, label: id, text: () => text });

afterEach(() => {
  leave.forEach((off) => off());
  leave = [];
});

describe("contextText", () => {
  it("sends what the page offers, in the order offered", () => {
    offer(item("draft:a", "The draft."), item("selection:1-2", "The words."));
    expect(contextText()).toBe("The draft.\n\nThe words.");
  });

  it("does not send a chip the owner removed, until it is put back", () => {
    offer(item("draft:a", "The draft."), item("selection:1-2", "The words."));
    setContextRemoved("draft:a", true);
    expect(contextText()).toBe("The words.");
    setContextRemoved("draft:a", false);
    expect(contextText()).toBe("The draft.\n\nThe words.");
  });

  it("puts back the chips an ask is about, and leaves the others removed", () => {
    offer(item("draft:a", "The draft."), item("selection:1-2", "The words."));
    setContextRemoved("draft:a", true);
    setContextRemoved("selection:1-2", true);
    restoreContext("draft:");
    expect(contextText()).toBe("The draft.");
  });

  it("forgets the removals when the page is left", () => {
    offer(item("draft:a", "The draft."));
    setContextRemoved("draft:a", true);
    leave.pop()?.();
    offer(item("draft:a", "The draft."));
    expect(contextText()).toBe("The draft.");
  });
});
