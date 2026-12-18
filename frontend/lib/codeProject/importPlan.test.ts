import { describe, expect, it } from "vitest";
import { apply } from "./commands";
import { clashingPaths, importCommands, titleFromSource } from "./importPlan";
import { EMPTY_PROJECT, newFile, type CodeProject } from "./model";

describe("import plan", () => {
  const files = [{ path: "Cargo.toml", text: "[package]" }, { path: "src/main.rs", text: "fn main() {}" }];

  it("imports the files, marks the suggested entry and names an unnamed project", () => {
    const commands = importCommands(EMPTY_PROJECT, files, { conflicts: "rename", entry: "src/main.rs", title: "msqueue" });
    expect(commands.map((c) => c.type)).toEqual(["importFiles", "setEntry", "setTitle"]);
    let project: CodeProject = EMPTY_PROJECT;
    for (const command of commands) {
      const result = apply(project, command);
      if (!result.ok) throw new Error(result.error.message);
      project = result.project;
    }
    expect(project.entry).toBe("src/main.rs");
    expect(project.title).toBe("msqueue");
    expect(project.files.map((f) => f.path)).toEqual(["Cargo.toml", "src/main.rs"]);
  });

  it("leaves an existing entry and title alone, and ignores an entry that was not imported", () => {
    const project: CodeProject = { ...EMPTY_PROJECT, title: "mine", entry: "a.rs", files: [newFile("a.rs", "x")] };
    expect(importCommands(project, files, { conflicts: "skip", entry: "src/main.rs", title: "other" }).map((c) => c.type)).toEqual(["importFiles"]);
    expect(importCommands(EMPTY_PROJECT, files, { conflicts: "skip", entry: "lib.rs", title: "" }).map((c) => c.type)).toEqual(["importFiles"]);
  });

  it("names the paths that would land on files already there", () => {
    const project: CodeProject = { ...EMPTY_PROJECT, files: [newFile("src/main.rs", "x")] };
    expect(clashingPaths(project, files.map((f) => f.path))).toEqual(["src/main.rs"]);
  });

  it("takes a project name from a folder or repository zip", () => {
    expect(titleFromSource("msqueue-main")).toBe("msqueue");
    expect(titleFromSource("msqueue")).toBe("msqueue");
  });
});
