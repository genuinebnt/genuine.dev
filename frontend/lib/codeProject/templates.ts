import { checkProject } from "./problems";
import { newFile, pathProblem, type CodeProject } from "./model";

/** A starting point for a new code project (board "Start from a template"). All of them use only the standard library. */
export interface Template {
  readonly id: string;
  /** The language tag over the card. */
  readonly tag: string;
  readonly name: string;
  /** The files, shown under the name. */
  readonly summary: string;
  /** A blank template asks for its first file's name. */
  readonly asksForFile?: boolean;
  readonly build: (title: string, firstFile?: string) => CodeProject;
}

const project = (title: string, entry: string, files: ReadonlyArray<readonly [path: string, code: string, language?: string]>, step: string): CodeProject => ({
  title,
  entry,
  files: files.map(([path, code, language]) => newFile(path, code, language ?? "")),
  steps: [{ id: "s1", file: entry, ranges: [[1, 1]], text: step }],
});

export const TEMPLATES: readonly Template[] = [
  {
    id: "rust-bin", tag: "Rust", name: "Binary", summary: "Cargo.toml · src/main.rs",
    build: (title) =>
      project(
        title,
        "src/main.rs",
        [
          ["Cargo.toml", `[package]\nname = "${crateName(title)}"\nversion = "0.1.0"\nedition = "2024"`],
          ["src/main.rs", 'fn main() {\n    println!("Hello, world!");\n}'],
        ],
        "The program starts here.",
      ),
  },
  {
    id: "rust-lib", tag: "Rust", name: "Library and test", summary: "src/lib.rs · tests/",
    build: (title) =>
      project(
        title,
        "src/lib.rs",
        [
          ["Cargo.toml", `[package]\nname = "${crateName(title)}"\nversion = "0.1.0"\nedition = "2024"`],
          ["src/lib.rs", "pub fn add(left: u64, right: u64) -> u64 {\n    left + right\n}"],
          ["tests/add.rs", `use ${crateName(title).replaceAll("-", "_")}::add;\n\n#[test]\nfn adds_two_numbers() {\n    assert_eq!(add(2, 2), 4);\n}`],
        ],
        "The function the tests call.",
      ),
  },
  {
    id: "python", tag: "Python", name: "Module", summary: "pkg/ · main.py",
    build: (title) =>
      project(
        title,
        "main.py",
        [
          ["pkg/__init__.py", ""],
          ["pkg/greeting.py", 'def greet(name: str) -> str:\n    return f"Hello, {name}!"'],
          ["main.py", 'from pkg.greeting import greet\n\nprint(greet("world"))'],
        ],
        "The script imports the package and runs.",
      ),
  },
  {
    id: "go", tag: "Go", name: "Module", summary: "go.mod · main.go",
    build: (title) =>
      project(
        title,
        "main.go",
        [
          ["go.mod", `module ${crateName(title)}\n\ngo 1.22`],
          ["main.go", 'package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello, world!")\n}'],
        ],
        "The program starts here.",
      ),
  },
  {
    id: "node", tag: "Node", name: "Script", summary: "package.json · index.js",
    build: (title) =>
      project(
        title,
        "index.js",
        [
          ["package.json", `{\n  "name": "${crateName(title)}",\n  "version": "0.1.0",\n  "main": "index.js"\n}`],
          ["index.js", 'console.log("Hello, world!");'],
        ],
        "The script starts here.",
      ),
  },
  {
    id: "blank", tag: "Empty", name: "Blank", summary: "one file, your name", asksForFile: true,
    build: (title, firstFile = "main.txt") => project(title, firstFile, [[firstFile, ""]], "Say what this file is for."),
  },
];

/** A lowercase, dash-separated name a package manager accepts; `project` when nothing is left. */
export function crateName(title: string): string {
  const name = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return /^[a-z]/.test(name) ? name : name === "" ? "project" : `p-${name}`;
}

/**
 * The project a template makes, or why it cannot be made (a blank project's file name is refused). The
 * result passes the project's own checks, so a new block never opens with problems.
 */
export function startProject(template: Template, title: string, firstFile?: string): { ok: true; project: CodeProject } | { ok: false; message: string } {
  const name = title.trim() === "" ? "project" : title.trim();
  if (template.asksForFile) {
    const problem = pathProblem((firstFile ?? "").trim());
    if (problem) return { ok: false, message: `The file name ${problem}` };
  }
  const built = template.build(name, template.asksForFile ? (firstFile ?? "").trim() : undefined);
  const errors = checkProject(built).filter((p) => p.severity === "error");
  return errors.length > 0 ? { ok: false, message: errors[0].message } : { ok: true, project: built };
}
