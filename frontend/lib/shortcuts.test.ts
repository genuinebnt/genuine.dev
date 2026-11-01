import { describe, expect, it } from "vitest";
import { PREFIX_WINDOW_MS, resolveShortcut, type PendingPrefix, type ShortcutInput } from "./shortcuts";

const press = (key: string, extra: Partial<ShortcutInput> = {}): ShortcutInput => ({
  key,
  modified: false,
  typing: false,
  signedIn: false,
  now: 1_000,
  ...extra,
});

describe("resolveShortcut", () => {
  it("jumps with G then a letter inside the window", () => {
    const first = resolveShortcut(press("g"), null);
    expect(first.action).toBeNull();
    const second = resolveShortcut(press("w", { now: 1_500 }), first.pending);
    expect(second.action).toEqual({ kind: "go", href: "/writing" });
    expect(second.pending).toBeNull();
  });

  it("forgets the G prefix after the window, treating the next key on its own", () => {
    const pending: PendingPrefix = { key: "g", at: 1_000 };
    const late = resolveShortcut(press("t", { now: 1_000 + PREFIX_WINDOW_MS + 1 }), pending);
    expect(late.action).toEqual({ kind: "toggle-mode" });
  });

  it("only jumps to admin areas when signed in", () => {
    const pending: PendingPrefix = { key: "g", at: 1_000 };
    expect(resolveShortcut(press("l"), pending).action).toBeNull();
    expect(resolveShortcut(press("l", { signedIn: true }), pending).action).toEqual({ kind: "go", href: "/admin" });
  });

  it("ignores letters while typing and combinations with modifiers", () => {
    expect(resolveShortcut(press("t", { typing: true }), null).action).toBeNull();
    expect(resolveShortcut(press("k", { modified: true }), null).action).toBeNull();
  });

  it("keeps owner actions behind sign-in", () => {
    expect(resolveShortcut(press("e"), null).action).toBeNull();
    expect(resolveShortcut(press("N", { signedIn: true }), null).action).toEqual({ kind: "new-post" });
  });
});
