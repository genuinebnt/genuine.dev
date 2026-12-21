import { describe, expect, it } from "vitest";
import { newFile } from "./model";
import { canDropInto, iconKey, treeRows } from "./tree";

const project = (...paths: string[]) => ({ files: paths.map((path) => newFile(path)) });

describe("treeRows", () => {
  it("lists folders before files at every level, each in name order", () => {
    const rows = treeRows(project("main.rs", "src/queue.rs", "Cargo.toml", "src/util/mod.rs", "tests/a.rs"));
    expect(rows.map((r) => `${" ".repeat(r.level)}${r.kind === "dir" ? "/" : ""}${r.name}`)).toEqual([
      "/src",
      " /util",
      "  mod.rs",
      " queue.rs",
      "/tests",
      " a.rs",
      "Cargo.toml",
      "main.rs",
    ]);
  });

  it("hides the children of a collapsed folder", () => {
    const rows = treeRows(project("src/a.rs", "src/b/c.rs", "z.rs"), new Set(["src"]));
    expect(rows.map((r) => r.path)).toEqual(["src", "z.rs"]);
  });

  it("holds an empty folder until a file lands in it", () => {
    const rows = treeRows(project("a.rs"), new Set(), ["docs/img"]);
    expect(rows.map((r) => r.path)).toEqual(["docs", "docs/img", "a.rs"]);
  });

  it("sorts numbers by value, so file10 follows file2", () => {
    expect(treeRows(project("file10.rs", "file2.rs")).map((r) => r.name)).toEqual(["file2.rs", "file10.rs"]);
  });
});

describe("iconKey", () => {
  it("is the extension, or the whole lower-cased name when there is none", () => {
    expect(iconKey("src/Main.RS")).toBe("rs");
    expect(iconKey("Cargo.toml")).toBe("toml");
    expect(iconKey("a.b/Makefile")).toBe("makefile");
    expect(iconKey(".gitignore")).toBe(".gitignore");
    expect(iconKey("a/b.typescript")).toBe("typescript");
  });
});

describe("canDropInto", () => {
  it("allows a file onto another folder or the top, not where it already is", () => {
    expect(canDropInto("src/main.rs", "tests")).toBe(true);
    expect(canDropInto("src/main.rs", "")).toBe(true);
    expect(canDropInto("src/main.rs", "src")).toBe(false);
    expect(canDropInto("Cargo.toml", "")).toBe(false);
  });
  it("never drops a folder into itself or inside itself", () => {
    expect(canDropInto("src", "src")).toBe(false);
    expect(canDropInto("src", "src/deep")).toBe(false);
    expect(canDropInto("src/deep", "src")).toBe(false);
    expect(canDropInto("src/deep", "tests")).toBe(true);
    expect(canDropInto("src", "srcs")).toBe(true);
  });
});
