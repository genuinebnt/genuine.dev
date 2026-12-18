import { describe, expect, it } from "vitest";
import { filterPalette, paletteItems, promptCommand, promptStart } from "./palette";
import { newFile, type CodeProject } from "./model";

const project: CodeProject = {
  title: "q",
  entry: "src/main.rs",
  files: [newFile("src/main.rs", "fn main() {}"), newFile("src/queue.rs", "struct Q;")],
  steps: [{ id: "s1", file: "src/queue.rs", ranges: [[1, 1]], text: "The struct" }],
};

describe("command palette", () => {
  it("lists only what is allowed in the current state", () => {
    const ids = (path: string | null) => paletteItems(project, path).map((i) => i.id);
    expect(ids("src/main.rs")).not.toContain("entry");
    expect(ids("src/queue.rs")).toContain("entry");
    expect(ids(null)).not.toContain("step-lines");
    expect(ids(null)).not.toContain("rename");
  });

  it("shows commands grouped when nothing is typed and files only when searching", () => {
    const items = paletteItems(project, "src/queue.rs");
    expect(filterPalette(items, "").some((i) => i.group === "OPEN")).toBe(false);
    expect(filterPalette(items, "queue")[0].label).toContain("queue");
    expect(filterPalette(items, "zip").map((i) => i.id)).toContain("download");
  });

  it("starts a prompt in the open file's folder and turns the answer into a command", () => {
    expect(promptStart("newFile", "src/queue.rs")).toBe("src/");
    expect(promptStart("moveTo", "src/queue.rs")).toBe("src");
    expect(promptStart("rename", "src/queue.rs")).toBe("src/queue.rs");
    expect(promptCommand("newFile", "src/util.rs", "src/queue.rs")).toEqual({ type: "createFile", path: "src/util.rs" });
    expect(promptCommand("newFile", "src/", "src/queue.rs")).toBeNull();
    expect(promptCommand("moveTo", "tests/", "src/queue.rs")).toEqual({ type: "moveEntries", paths: ["src/queue.rs"], toFolder: "tests" });
    expect(promptCommand("rename", "src/queue.rs", "src/queue.rs")).toBeNull();
  });
});
