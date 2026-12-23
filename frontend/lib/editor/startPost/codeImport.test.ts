import { describe, expect, it } from "vitest";
import type { ImportSource, SourceFile } from "../../codeProject/importRead";
import { newFile, type CodeProject } from "../../codeProject/model";
import { addDropped, addPostCode, unusedPostCode } from "./codeImport";

const file = (path: string, text: string): SourceFile => ({ path, size: text.length, read: async () => new TextEncoder().encode(text) });
const project = (name: string, files: SourceFile[]): ImportSource => ({ name, files });

describe("addDropped", () => {
  it("brings a folder's source files as pieces with their paths and counts what it leaves out", async () => {
    const dropped = await addDropped(
      project("ring", [file("src/lib.rs", "pub mod queue;"), file("Cargo.toml", "[package]"), file("README.md", "# Ring"), file("target/debug/ring", "x"), file(".env", "TOKEN=1"), file("Cargo.lock", "x")]),
      [],
    );
    expect(dropped.pieces).toEqual([
      { id: "c1", path: "Cargo.toml", text: "[package]" },
      { id: "c2", path: "src/lib.rs", text: "pub mod queue;" },
    ]);
    expect(dropped.note).toBe("Added 2 files from ring. Left out: target, .env (1), lockfiles (1), 1 document (paste the part the post needs).");
  });

  it("takes a lone log as a paste and a lone source file as code", async () => {
    const dropped = await addDropped(project("", [file("crash.log", "panicked at 09:12"), file("queue.rs", "pub struct Queue;")]), [{ id: "m1", text: "earlier" }]);
    expect(dropped.pieces).toEqual([
      { id: "m2", text: "panicked at 09:12", name: "crash.log" },
      { id: "c1", path: "queue.rs", text: "pub struct Queue;" },
    ]);
  });

  it("gives a file dropped again its old id, so it is replaced and not given twice", async () => {
    const dropped = await addDropped(project("ring", [file("src/lib.rs", "fn b() {}")]), [{ id: "c4", path: "src/lib.rs", text: "fn a() {}" }]);
    expect(dropped.pieces).toEqual([{ id: "c4", path: "src/lib.rs", text: "fn b() {}" }]);
  });

  it("says when a drop held nothing it could read", async () => {
    const dropped = await addDropped(project("", [file("logo.png", "x")]), []);
    expect(dropped).toEqual({ pieces: [], note: "Nothing was added. Left out: images and binaries (1)." });
  });
});

describe("the post's own code", () => {
  const inPost = (title: string, files: [string, string][]): CodeProject => ({ title, steps: [], entry: null, files: files.map(([path, code]) => newFile(path, code)) });

  it("offers the files that are not in the material yet, telling two projects with the same path apart", () => {
    const projects = [inPost("Pool", [["src/lib.rs", "a"], ["README.md", "# Pool"], ["empty.rs", " "]]), inPost("Log", [["src/lib.rs", "b"]])];
    expect(unusedPostCode(projects, [{ id: "c1", path: "README.md", text: "# Pool" }])).toEqual([
      { path: "src/lib.rs", text: "a" },
      { path: "Log/src/lib.rs", text: "b" },
    ]);
  });

  it("adds them all as code, a README too, and says how many did not fit", () => {
    const given = Array.from({ length: 39 }, (_, at) => ({ id: `m${at + 1}`, text: "x" }));
    const added = addPostCode([{ path: "README.md", text: "# Pool" }, { path: "src/lib.rs", text: "a" }], given);
    expect(added).toEqual({ pieces: [{ id: "c1", path: "README.md", text: "# Pool" }], note: "Added 1 file from this post. Left out: 1 file more than one post can take." });
  });
});
