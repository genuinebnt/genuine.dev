import { describe, expect, it } from "vitest";
import { analyse, readPicked } from "./importAnalyse";
import type { ImportSource, SourceFile } from "./importRead";

const enc = new TextEncoder();
const file = (path: string, content: string | Uint8Array): SourceFile => {
  const bytes = typeof content === "string" ? enc.encode(content) : content;
  return { path, size: bytes.length, read: async () => bytes };
};

const source: ImportSource = {
  name: "ws",
  files: [
    file("ws.code-workspace", '{ // two\n "folders": [ { "path": "msqueue" }, { "path": "empty" } ] }'),
    file("msqueue/Cargo.toml", '[package]\nname = "q"'),
    file("msqueue/src/main.rs", "fn main() {}"),
    file("msqueue/.gitignore", "*.tmp\n"),
    file("msqueue/a.tmp", "x"),
    file("msqueue/.env", "SECRET=1"),
    file("msqueue/.vscode/launch.json", '{"configurations":[{"program":"${workspaceFolder}/src/main.rs"}]}'),
    file("other/x.rs", "fn x() {}"),
  ],
};

describe("analyse", () => {
  it("opens the first workspace folder as the project root and reads what its manifests say", async () => {
    const a = await analyse(source, null);
    expect(a.root).toBe("msqueue");
    expect(a.workspace?.map((w) => w.path)).toEqual(["msqueue"]);
    expect(a.scan.found.map((f) => f.path)).toEqual(["Cargo.toml", "src/main.rs"]);
    expect(a.scan.skipped.map((s) => s.label).sort()).toEqual([".env", ".vscode", "git and editor files", "in .gitignore"]);
    expect(a.detected).toEqual({ language: "Rust", via: "Cargo.toml", entry: "src/main.rs", confirmedBy: ".vscode/launch.json" });
  });

  it("takes a plain folder as it is", async () => {
    const a = await analyse({ name: "p", files: [file("main.py", "print(1)"), file("requirements.txt", "")] }, null);
    expect(a.workspace).toBeNull();
    expect(a.detected?.language).toBe("Python");
  });
});

describe("readPicked", () => {
  it("reads the ticked files and names one that is really a binary", async () => {
    const files = [file("a.rs", "fn a() {}"), file("b.dat", new Uint8Array([1, 0, 2])), file("c.rs", "skipped")];
    const { texts, binary } = await readPicked(files, new Set(["a.rs", "b.dat"]));
    expect(texts).toEqual([{ path: "a.rs", text: "fn a() {}" }]);
    expect(binary).toEqual(["b.dat"]);
  });
});
