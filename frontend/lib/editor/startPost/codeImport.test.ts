import { describe, expect, it } from "vitest";
import type { ImportSource, SourceFile } from "../../codeProject/importRead";
import { addDropped } from "./codeImport";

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
      { id: "m2", text: "panicked at 09:12" },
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
