import { describe, expect, it } from "vitest";
import { PREFIX_WINDOW_MS, resolveShortcut, shortcutGroupsFor, tipText, type PendingPrefix, type ShortcutInput } from "./shortcuts";

const press = (key: string, extra: Partial<ShortcutInput> = {}): ShortcutInput => ({
  key,
  modified: false,
  typing: false,
  signedIn: false,
  now: 1_000,
  ...extra,
});

describe("resolveShortcut", () => {
  it("turns focus reading on with F as well as Z", () => {
    expect(resolveShortcut(press("f"), null).action).toEqual({ kind: "toggle-zen" });
    expect(resolveShortcut(press("z"), null).action).toEqual({ kind: "toggle-zen" });
  });

  it("jumps with G then a letter inside the window", () => {
    const first = resolveShortcut(press("g"), null);
    expect(first.action).toBeNull();
    const second = resolveShortcut(press("w", { now: 1_500 }), first.pending);
    expect(second.action).toEqual({ kind: "go", href: "/writing" });
    expect(second.pending).toBeNull();
  });

  it("forgets the G prefix after the window, treating the next key on its own", () => {
    const pending: PendingPrefix = { key: "g", until: 1_000 + PREFIX_WINDOW_MS };
    const late = resolveShortcut(press("t", { now: 1_000 + PREFIX_WINDOW_MS + 1 }), pending);
    expect(late.action).toEqual({ kind: "toggle-mode" });
  });

  it("only jumps to admin areas when signed in", () => {
    const pending: PendingPrefix = { key: "g", until: 1_000 + PREFIX_WINDOW_MS };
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

describe("shortcutGroupsFor", () => {
  const titles = (path: string, signedIn = false) => shortcutGroupsFor(path, signedIn).map((g) => g.title);

  it("lists a page's own keys before the global ones", () => {
    expect(titles("/writing/some-post")[0]).toBe("Reading a post");
    expect(titles("/graph")[0]).toBe("On the graph");
    expect(titles("/admin/edit/some-post", true)[0]).toBe("In the editor");
  });

  it("lists the Calendar's keys first for the owner, and none of the global ones twice", () => {
    expect(titles("/admin/calendar", true)[0]).toBe("On the Calendar");
    const keys = shortcutGroupsFor("/admin/calendar", true).find((g) => g.title === "On the Calendar")?.rows.flatMap((r) => r.keys) ?? [];
    expect(keys).not.toContain("T");
    expect(keys).not.toContain("N");
  });

  it("lists the Articles views first, on keys that do nothing on their own elsewhere", () => {
    const [articles] = shortcutGroupsFor("/writing", false);
    expect(articles.title).toBe("On Articles");
    for (const key of articles.rows.flatMap((row) => row.keys)) expect(resolveShortcut(press(key), null)).toEqual({ action: null, pending: null });
  });

  it("leaves reading keys off pages that are not read", () => {
    expect(titles("/series")).not.toContain("Reading a post");
  });

  it("offers Edit only where there is a document to edit", () => {
    const rows = (path: string) => shortcutGroupsFor(path, true).flatMap((g) => g.rows.map((r) => r.label));
    expect(rows("/writing/some-post")).toContain("Edit this page");
    expect(rows("/series")).not.toContain("Edit this page");
  });

  it.each(["/", "/writing", "/writing/some-post", "/wiki/book/page", "/graph", "/admin/new", "/admin/edit/x"])(
    "gives no two keys on %s the same job",
    (path) => {
      // A G-prefixed jump reuses letters on purpose; it is a second key, not a shortcut of its own.
      const single = shortcutGroupsFor(path, true)
        .filter((g) => !g.title.startsWith("Jump"))
        .flatMap((g) => g.rows.map((r) => r.keys.join(" ")));
      expect(new Set(single).size).toBe(single.length);
    },
  );
});

describe("tipText", () => {
  it("appends the shortcut for what the control does", () => {
    expect(tipText("Search", "search")).toBe("Search · ⌘K");
    expect(tipText("Close")).toBe("Close");
  });
});
