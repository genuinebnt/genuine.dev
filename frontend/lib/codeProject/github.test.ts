import { describe, expect, it } from "vitest";
import { githubUrl, repoPathProblem, repoProblem } from "./github";

describe("GitHub link", () => {
  it("accepts owner/name and nothing that could leave github.com", () => {
    expect(repoProblem("acme/ring-log")).toBeNull();
    for (const bad of ["acme", "a/b/c", "../evil", "acme/..", "a b/c", ""]) expect(repoProblem(bad), bad).not.toBeNull();
  });

  it("accepts a relative folder only", () => {
    expect(repoPathProblem("demo/src")).toBeNull();
    for (const bad of ["", "/abs", "a//b", "a/../b", "a b"]) expect(repoPathProblem(bad), bad).not.toBeNull();
  });

  it("builds the file address, with the folder and a line range", () => {
    expect(githubUrl("acme/ring", "demo", "src/main.rs")).toBe("https://github.com/acme/ring/blob/HEAD/demo/src/main.rs");
    expect(githubUrl("acme/ring", null, "a.rs", [3, 3])).toBe("https://github.com/acme/ring/blob/HEAD/a.rs#L3");
    expect(githubUrl("acme/ring", "", "a.rs", [3, 9])).toBe("https://github.com/acme/ring/blob/HEAD/a.rs#L3-L9");
    expect(githubUrl(null, null, "a.rs")).toBeNull();
    expect(githubUrl("nope", null, "a.rs")).toBeNull();
  });
});
