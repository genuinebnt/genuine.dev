import { describe, expect, it } from "vitest";
import { isIgnored, parseGitignore } from "./gitignore";

const ignored = (rules: string, path: string) => isIgnored(parseGitignore(rules), path);

describe("gitignore", () => {
  it("matches a bare name at any depth and a folder with its contents", () => {
    expect(ignored("target/\n", "target/debug/a.o")).toBe(true);
    expect(ignored("target/\n", "crates/x/target/a.o")).toBe(true);
    expect(ignored("*.log\n", "logs/a.log")).toBe(true);
    expect(ignored("*.log\n", "a.rs")).toBe(false);
  });
  it("anchors a pattern with a slash to the root", () => {
    expect(ignored("/build\n", "build/a.js")).toBe(true);
    expect(ignored("/build\n", "src/build/a.js")).toBe(false);
    expect(ignored("docs/*.md\n", "docs/a.md")).toBe(true);
    expect(ignored("docs/*.md\n", "docs/deep/a.md")).toBe(false);
  });
  it("lets a later negation bring a file back, but not out of an ignored folder", () => {
    expect(ignored("*.env\n!keep.env\n", "keep.env")).toBe(false);
    expect(ignored("out/\n!out/keep.txt\n", "out/keep.txt")).toBe(true);
  });
  it("reads double stars, comments and blank lines", () => {
    expect(ignored("# c\n\n**/gen/**\n", "a/b/gen/x.rs")).toBe(true);
    expect(ignored("a/**/z.rs\n", "a/b/c/z.rs")).toBe(true);
    expect(ignored("a/**/z.rs\n", "a/z.rs")).toBe(true);
  });
});
