import { describe, expect, it } from "vitest";
import { newFile, type CodeProject } from "./model";
import { canRunFile, runBlocker, suggestedEntry } from "./runnable";

const project = (paths: string[], entry: string | null = null): CodeProject => ({ title: "t", files: paths.map((p) => newFile(p, "x")), steps: [], entry }) as CodeProject;

describe("canRunFile", () => {
  it("runs the languages the sandbox has, by fence token or by extension", () => {
    expect(canRunFile({ path: "src/main.rs", language: "" })).toBe(true);
    expect(canRunFile({ path: "app.py", language: "" })).toBe(true);
    expect(canRunFile({ path: "x.txt", language: "py" })).toBe(true);
  });

  it("does not run what the sandbox has no image for", () => {
    expect(canRunFile({ path: "Cargo.toml", language: "" })).toBe(false);
    expect(canRunFile({ path: "a.ts", language: "" })).toBe(false);
    expect(canRunFile({ path: "a.rs", language: "typescript" })).toBe(false);
  });
});

describe("suggestedEntry", () => {
  it("prefers the open file, then the first file that can run", () => {
    const p = project(["README.md", "a.py", "b.py"]);
    expect(suggestedEntry(p, "b.py")).toBe("b.py");
    expect(suggestedEntry(p, "README.md")).toBe("a.py");
    expect(suggestedEntry(project(["README.md"]), null)).toBeNull();
  });
});

describe("runBlocker", () => {
  it("explains why a project of only documents cannot run", () => {
    expect(runBlocker(project(["a.md"]))).toMatch(/Run needs/);
    expect(runBlocker(project(["a.md", "b.go"]))).toBeNull();
  });
});
