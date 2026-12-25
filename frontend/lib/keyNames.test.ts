import { describe, expect, it } from "vitest";
import { hasMacKeys, writtenKeys } from "./keyNames";

describe("writtenKeys", () => {
  it("leaves the signs alone on a Mac", () => {
    expect(writtenKeys("Publish ⌘⇧P", true)).toBe("Publish ⌘⇧P");
  });

  it.each([
    ["⌘K", "Ctrl+K"],
    ["⌥⌘\\", "Ctrl+Alt+\\"],
    ["⇧⌘↵", "Ctrl+Shift+↵"],
    ["⌘", "Ctrl"],
    ["⌘ click", "Ctrl click"],
    ["drag it back, or ⌥⇧ and an arrow", "drag it back, or Alt+Shift and an arrow"],
    ["⌘↵ steers · ⌥↵ queues · esc stops", "Ctrl+↵ steers · Alt+↵ queues · esc stops"],
    ["Nothing to press", "Nothing to press"],
  ])("writes %s as %s elsewhere", (keys, expected) => {
    expect(writtenKeys(keys, false)).toBe(expected);
  });

  it("knows the computers with a Mac keyboard", () => {
    expect(["MacIntel", "iPhone", "Win32", "Linux x86_64"].map((name) => hasMacKeys(name))).toEqual([true, true, false, false]);
  });
});
