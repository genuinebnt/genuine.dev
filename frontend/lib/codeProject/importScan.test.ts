import { describe, expect, it } from "vitest";
import { detectProject } from "./detect";
import { budgetOf, looksBinary, scanEntries, type RawEntry } from "./importScan";
import { parseJsonc } from "./jsonc";
import { parseWorkspace, rebaseEntries } from "./workspace";

const e = (path: string, size = 100): RawEntry => ({ path, size });

describe("scanEntries", () => {
  const entries = [
    e("Cargo.toml", 118), e("src/main.rs", 500), e("src/queue.rs", 1900), e("README.md", 6200),
    e(".git/HEAD"), e(".git/config"), e("target/debug/a"), e("node_modules/x/index.js"), e("node_modules/y/index.js"),
    e("Cargo.lock"), e("logo.png"), e(".vscode/launch.json"), e(".vscode/settings.json"), e(".env"), e(".env.local"), e("notes.tmp"), e("big.rs", 40000),
  ];
  const scan = scanEntries(entries, "*.tmp\n");

  it("keeps source and says what it left out, with counts", () => {
    expect(scan.found.map((f) => f.path)).toEqual(["Cargo.toml", "README.md", "src/main.rs", "src/queue.rs"]);
    const count = (label: string) => scan.skipped.find((s) => s.label === label)?.count;
    expect([count(".git"), count("target"), count("node_modules"), count("lockfiles"), count("images and binaries"), count(".vscode"), count(".env"), count("in .gitignore"), count("over 32 KB")]).toEqual([2, 1, 2, 1, 1, 2, 2, 1, 1]);
    expect(scan.skippedTotal).toBe(entries.length - scan.found.length);
  });

  it("ticks source in reading order and leaves documents unticked", () => {
    expect(scan.found.filter((f) => f.ticked).map((f) => f.path)).toEqual(["Cargo.toml", "src/main.rs", "src/queue.rs"]);
  });

  it("stops ticking at the limits so nothing is trimmed behind the writer's back", () => {
    const many = Array.from({ length: 30 }, (_, i) => e(`src/f${String(i).padStart(2, "0")}.rs`, 10));
    expect(scanEntries(many, null).found.filter((f) => f.ticked)).toHaveLength(24);
    const heavy = [e("a.rs", 30000), e("b.rs", 30000), e("c.rs", 30000)];
    expect(scanEntries(heavy, null).found.map((f) => f.ticked)).toEqual([true, true, false]);
  });

  it("measures a pick against the limits", () => {
    const found = scanEntries([e("a.rs", 30000), e("b.rs", 30000), e("c.rs", 30000)], null).found;
    expect(budgetOf(found, new Set(found.map((f) => f.path))).over).toBe(true);
    expect(budgetOf(found, new Set(["a.rs"]))).toEqual({ files: 1, bytes: 30000, over: false });
  });

  it("spots a binary by a NUL byte", () => {
    expect(looksBinary(new Uint8Array([104, 105, 0, 1]))).toBe(true);
    expect(looksBinary(new TextEncoder().encode("fn main() {}"))).toBe(false);
  });
});

describe("detectProject", () => {
  const files: Record<string, string> = {
    "Cargo.toml": '[package]\nname = "q"\n',
    ".vscode/launch.json": '// debug\n{ "configurations": [ { "program": "${workspaceFolder}/src/main.rs", }, ], }',
  };
  const read = (p: string) => files[p] ?? null;

  it("suggests the language from the manifest and confirms the entry with launch.json", () => {
    const found = detectProject(["Cargo.toml", "src/main.rs", ".vscode/launch.json"], read);
    expect(found).toEqual({ language: "Rust", via: "Cargo.toml", entry: "src/main.rs", confirmedBy: ".vscode/launch.json" });
  });

  it("reads package.json main and a Go module's entry", () => {
    const pkg = { "package.json": '{"main":"./lib/app.js"}' };
    expect(detectProject(["package.json", "lib/app.js"], (p) => (pkg as Record<string, string>)[p] ?? null)?.entry).toBe("lib/app.js");
    expect(detectProject(["go.mod", "cmd/x/main.go"], (p) => (p === "go.mod" ? "module x" : null))?.entry).toBe("cmd/x/main.go");
  });

  it("says nothing when no manifest is there", () => {
    expect(detectProject(["notes.txt"], () => null)).toBeNull();
  });
});

describe("workspace and jsonc", () => {
  it("reads comments and trailing commas", () => {
    expect(parseJsonc('{ "a": "x // not a comment", /* c */ "b": [1,2,], }')).toEqual({ a: "x // not a comment", b: [1, 2] });
    expect(parseJsonc("{ broken")).toBeNull();
  });

  it("lists the folders of a workspace and takes one as the project root", () => {
    const folders = parseWorkspace('{ "folders": [ { "path": "msqueue" }, { "path": "../other" }, { "path": ".", "name": "root" } ] }');
    expect(folders).toEqual([{ path: "msqueue", name: "msqueue" }, { path: "", name: "root" }]);
    expect(rebaseEntries([e("msqueue/Cargo.toml"), e("other/x")], "msqueue").map((x) => x.path)).toEqual(["Cargo.toml"]);
    expect(parseWorkspace("{}")).toBeNull();
  });
});
