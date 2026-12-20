import { describe, expect, it } from "vitest";
import { noteRef, openNote, readStack, writeStack } from "./noteStack";

describe("noteRef", () => {
  it("reads a post and a wiki page and refuses other pages", () => {
    expect(noteRef("/writing/lru-cache")).toEqual({ kind: "posts", slug: "lru-cache" });
    expect(noteRef("/wiki/databases/btree/")).toEqual({ kind: "wiki", slug: "btree" });
    expect(noteRef("/series/parser")).toBeNull();
    expect(noteRef("/writing/a/b")).toBeNull();
  });
});

describe("the stack in the URL", () => {
  it("round-trips and keeps other parameters", () => {
    const search = writeStack("?ref=feed", ["/writing/a", "/wiki/b/c"]);
    expect(readStack(search)).toEqual(["/writing/a", "/wiki/b/c"]);
    expect(new URLSearchParams(search).get("ref")).toBe("feed");
    expect(writeStack(search, [])).toBe("?ref=feed");
  });

  it("drops paths that are not notes and repeats", () => {
    expect(readStack("?n=/writing/a&n=/about&n=/writing/a")).toEqual(["/writing/a"]);
  });
});

describe("openNote", () => {
  it("appends from the front pane", () => {
    expect(openNote(["/writing/a"], 0, "/writing/b", "/writing/base")).toEqual(["/writing/a", "/writing/b"]);
  });

  it("closes the panes after the one a link was in", () => {
    expect(openNote(["/writing/a", "/writing/b"], 0, "/writing/c", "/writing/base")).toEqual(["/writing/a", "/writing/c"]);
  });

  it("opens from the page itself as the only pane", () => {
    expect(openNote(["/writing/a"], -1, "/writing/c", "/writing/base")).toEqual(["/writing/c"]);
  });

  it("goes back to a page already in the trail instead of stacking it twice", () => {
    expect(openNote(["/writing/a", "/writing/b"], 1, "/writing/a", "/writing/base")).toEqual(["/writing/a"]);
  });

  it("a link back to the page itself closes the stack", () => {
    expect(openNote(["/writing/a"], 0, "/writing/base", "/writing/base")).toEqual([]);
  });
});
