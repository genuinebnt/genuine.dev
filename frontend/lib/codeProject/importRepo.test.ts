import { describe, expect, it } from "vitest";
import { keepFolder, repoProjectName, sourceFromRepoZip } from "./importRepo";
import { buildZip } from "./zip";

const f = (path: string) => ({ path });

describe("keepFolder", () => {
  it("keeps only the files under the folder, with paths relative to it", () => {
    const files = [f("src/main.rs"), f("docs/a.md"), f("docs/deep/b.md"), f("docsx/c.md")];
    expect(keepFolder(files, "docs").map((x) => x.path)).toEqual(["a.md", "deep/b.md"]);
  });

  it("keeps everything when no folder was named", () => {
    expect(keepFolder([f("a"), f("b/c")], "").length).toBe(2);
    expect(keepFolder([f("a")], "/").length).toBe(1);
  });
});

describe("repoProjectName", () => {
  it("names the project after the folder, else the repository", () => {
    expect(repoProjectName("rustlings", "")).toBe("rustlings");
    expect(repoProjectName("genuine.dev", "backend/crates/runner")).toBe("runner");
  });
});

describe("sourceFromRepoZip", () => {
  it("drops GitHub's top folder and keeps the asked folder", async () => {
    const zip = buildZip("owner-repo-abc123", [
      { path: "README.md", content: "hi" },
      { path: "examples/one.py", content: "print(1)" },
    ]);
    const source = sourceFromRepoZip(zip, "repo", "examples");
    expect(source.name).toBe("examples");
    expect(source.files.map((x) => x.path)).toEqual(["one.py"]);
    expect(new TextDecoder().decode(await source.files[0].read())).toBe("print(1)");
  });
});
