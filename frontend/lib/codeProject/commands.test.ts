import { describe, expect, it } from "vitest";
import { apply, applyAll, nextStepId, stepsThatNameAny, type ProjectCommand } from "./commands";
import { MAX_BYTES, MAX_FILES, newFile, type CodeProject } from "./model";

const lines = (n: number, prefix = "l") => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`).join("\n");

function project(over: Partial<CodeProject> = {}): CodeProject {
  return {
    title: "msqueue",
    files: [newFile("src/main.rs", lines(10)), newFile("src/queue.rs", lines(30)), newFile("tests/two.rs", lines(5)), newFile("Cargo.toml", "[package]")],
    steps: [
      { id: "s1", file: "src/queue.rs", ranges: [[4, 7]], text: "A node." },
      { id: "s2", file: "src/main.rs", ranges: [[2, 3]], text: "Producers." },
      { id: "s3", file: "src/queue.rs", ranges: [[20, 22]], text: "Enqueue." },
    ],
    entry: "src/main.rs",
    ...over,
  };
}

function ok(p: CodeProject, c: ProjectCommand) {
  const r = apply(p, c);
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r;
}

function refused(p: CodeProject, c: ProjectCommand) {
  const r = apply(p, c);
  if (r.ok) throw new Error("expected a refusal");
  return r.error;
}

describe("renaming and moving", () => {
  it("renames a file and carries its steps and entry mark", () => {
    const { project: next } = ok(project(), { type: "renameEntry", path: "src/main.rs", to: "src/app.rs" });
    expect(next.files.map((f) => f.path)).toContain("src/app.rs");
    expect(next.steps.find((s) => s.id === "s2")?.file).toBe("src/app.rs");
    expect(next.entry).toBe("src/app.rs");
  });

  it("renames a folder, which moves every file inside it", () => {
    const { project: next } = ok(project(), { type: "renameEntry", path: "src", to: "crates/core" });
    expect(next.files.map((f) => f.path)).toEqual(["crates/core/main.rs", "crates/core/queue.rs", "tests/two.rs", "Cargo.toml"]);
    expect(next.steps.map((s) => s.file)).toEqual(["crates/core/queue.rs", "crates/core/main.rs", "crates/core/queue.rs"]);
  });

  it("refuses a name that is taken, a bad path, and a file that would sit inside another file", () => {
    expect(refused(project(), { type: "renameEntry", path: "src/main.rs", to: "src/queue.rs" }).code).toBe("PathTaken");
    expect(refused(project(), { type: "renameEntry", path: "src/main.rs", to: "src/../x.rs" }).code).toBe("InvalidPath");
    expect(refused(project(), { type: "renameEntry", path: "src/main.rs", to: "Cargo.toml/x.rs" }).code).toBe("PathTaken");
    expect(refused(project(), { type: "renameEntry", path: "nope.rs", to: "x.rs" }).code).toBe("UnknownFile");
  });

  it("moves files and folders into a folder, keeping their names", () => {
    const { project: next } = ok(project(), { type: "moveEntries", paths: ["Cargo.toml", "tests"], toFolder: "src" });
    expect(next.files.map((f) => f.path)).toEqual(["src/main.rs", "src/queue.rs", "src/tests/two.rs", "src/Cargo.toml"]);
  });

  it("moves to the top level with an empty folder", () => {
    expect(ok(project(), { type: "moveEntries", paths: ["src/main.rs"], toFolder: "" }).project.files[0].path).toBe("main.rs");
  });

  it("refuses to move a folder into itself, and a move that makes two files clash", () => {
    expect(refused(project(), { type: "moveEntries", paths: ["src"], toFolder: "src/inner" }).code).toBe("InvalidPath");
    const clash = project({ files: [newFile("a/x.rs"), newFile("b/x.rs")], steps: [], entry: null });
    expect(refused(clash, { type: "moveEntries", paths: ["a/x.rs", "b/x.rs"], toFolder: "" }).code).toBe("PathTaken");
  });

  it("leaves the project untouched when a command is refused", () => {
    const before = project();
    expect(apply(before, { type: "renameEntry", path: "src/main.rs", to: "src/queue.rs" }).ok).toBe(false);
    expect(before).toEqual(project());
  });
});

describe("creating, duplicating, deleting", () => {
  it("creates a file, and refuses a taken path or a folder's name", () => {
    expect(ok(project(), { type: "createFile", path: "src/lib.rs", text: "pub fn x() {}\r\n" }).project.files.at(-1)?.code).toBe("pub fn x() {}");
    expect(refused(project(), { type: "createFile", path: "src/main.rs" }).code).toBe("PathTaken");
    expect(refused(project(), { type: "createFile", path: "src" }).code).toBe("PathTaken");
    expect(refused(project(), { type: "createFile", path: "has space.rs" }).message).toContain("letters, digits");
  });

  it("names a duplicate next to the original and counts up when that is taken", () => {
    const once = ok(project(), { type: "duplicateFile", path: "src/queue.rs" }).project;
    expect(once.files.at(-1)?.path).toBe("src/queue-copy.rs");
    expect(ok(once, { type: "duplicateFile", path: "src/queue.rs" }).project.files.at(-1)?.path).toBe("src/queue-copy-2.rs");
  });

  it("deletes a folder with the steps that name its files, and says so", () => {
    const r = ok(project(), { type: "deleteEntries", paths: ["src"] });
    expect(r.project.files.map((f) => f.path)).toEqual(["tests/two.rs", "Cargo.toml"]);
    expect(r.project.steps).toEqual([]);
    expect(r.project.entry).toBeNull();
    expect(r.notes[0]).toMatch(/Removed 3 steps/);
  });

  it("counts the steps a delete would remove before it runs", () => {
    expect(stepsThatNameAny(project(), ["src/queue.rs"])).toBe(2);
    expect(stepsThatNameAny(project(), ["Cargo.toml"])).toBe(0);
  });
});

describe("editing a file's text", () => {
  it("shifts the steps below inserted lines and the markers with them", () => {
    const p = project();
    const withMarks = ok(p, { type: "setFileMarkers", path: "src/queue.rs", markers: { highlight: [[21, 21]] } }).project;
    const text = ["l1", "l2", "NEW1", "NEW2", ...lines(30).split("\n").slice(2)].join("\n");
    const r = ok(withMarks, { type: "setFileText", path: "src/queue.rs", text });
    expect(r.project.steps.find((s) => s.id === "s1")?.ranges).toEqual([[6, 9]]);
    expect(r.project.steps.find((s) => s.id === "s3")?.ranges).toEqual([[22, 24]]);
    expect(r.project.files.find((f) => f.path === "src/queue.rs")?.highlight).toEqual([[23, 23]]);
    expect(r.project.steps.find((s) => s.id === "s2")?.ranges).toEqual([[2, 3]]);
  });

  it("says when a step lost all its lines and shows the whole file", () => {
    const text = lines(30).split("\n").filter((_, i) => i < 3 || i > 6).join("\n"); // lines 4-7 gone
    const r = ok(project(), { type: "setFileText", path: "src/queue.rs", text });
    expect(r.project.steps.find((s) => s.id === "s1")?.ranges).toEqual([]);
    expect(r.notes.join(" ")).toMatch(/1 step in src\/queue.rs lost the lines/);
  });

  it("changes nothing when the text is the same", () => {
    const p = project();
    const r = ok(p, { type: "setFileText", path: "src/main.rs", text: `${lines(10)}\n` });
    expect(r.project).toBe(p);
    expect(r.changes).toEqual([]);
  });

  it("refuses text that takes the project over its size", () => {
    const e = refused(project(), { type: "setFileText", path: "src/main.rs", text: "x".repeat(MAX_BYTES) });
    expect(e.code).toBe("OverLimit");
  });

  it("measures the limit in bytes, not characters", () => {
    expect(refused(project({ files: [newFile("a.rs")] , steps: [], entry: null }), { type: "setFileText", path: "a.rs", text: "é".repeat(MAX_BYTES / 2 + 1) }).code).toBe("OverLimit");
  });
});

describe("limits, language, title, entry, markers", () => {
  it("refuses a file past the file limit", () => {
    const full = project({ files: Array.from({ length: MAX_FILES }, (_, i) => newFile(`f${i}.rs`)), steps: [], entry: null });
    expect(refused(full, { type: "createFile", path: "one-more.rs" }).code).toBe("OverLimit");
  });

  it("validates a language, a title, the entry and marker lines", () => {
    expect(refused(project(), { type: "setFileLanguage", path: "src/main.rs", language: "not a language" }).code).toBe("InvalidValue");
    expect(ok(project(), { type: "setFileLanguage", path: "src/main.rs", language: " Rust " }).project.files[0].language).toBe("rust");
    expect(refused(project(), { type: "setTitle", title: 'say "hi"' }).code).toBe("InvalidValue");
    expect(refused(project(), { type: "setEntry", path: "nope.rs" }).code).toBe("UnknownFile");
    expect(ok(project(), { type: "setEntry", path: null }).project.entry).toBeNull();
    expect(refused(project(), { type: "setFileMarkers", path: "tests/two.rs", markers: { ins: [[4, 9]] } }).code).toBe("MarkerLinesOutOfRange");
  });
});

describe("the GitHub link", () => {
  it("keeps a valid repository and folder, drops the folder with the repository, refuses the rest", () => {
    const set = ok(project(), { type: "setRepo", repo: " acme/ring-log ", path: "demo/" }).project;
    expect([set.repo, set.repoPath]).toEqual(["acme/ring-log", "demo"]);
    const cleared = ok(set, { type: "setRepo", repo: "", path: "demo" }).project;
    expect([cleared.repo, cleared.repoPath]).toEqual([null, null]);
    expect(refused(project(), { type: "setRepo", repo: "acme", path: null }).code).toBe("InvalidValue");
    expect(refused(project(), { type: "setRepo", repo: "acme/x", path: "../up" }).code).toBe("InvalidValue");
  });
});

describe("step colours", () => {
  it("sets, keeps through other edits, clears with null, and refuses a colour off the palette", () => {
    const set = ok(project(), { type: "editStep", id: "s2", patch: { color: 4 } }).project;
    expect(set.steps[1].color).toBe(4);
    const retitled = ok(set, { type: "editStep", id: "s2", patch: { text: "Producers push." } }).project;
    expect(retitled.steps[1].color).toBe(4);
    const cleared = ok(retitled, { type: "editStep", id: "s2", patch: { color: null } }).project;
    expect("color" in cleared.steps[1]).toBe(false);
    expect(refused(project(), { type: "editStep", id: "s1", patch: { color: 11 } }).code).toBe("InvalidValue");
  });
});

describe("steps", () => {
  it("adds a step with a generated id, at a position, with its lines checked", () => {
    const r = ok(project(), { type: "addStep", file: "src/main.rs", ranges: [[1, 1]], text: "  First.  ", index: 0 });
    expect(r.project.steps[0]).toMatchObject({ id: "s4", file: "src/main.rs", text: "First." });
    expect(refused(project(), { type: "addStep", file: "src/main.rs", ranges: [[1, 11]], text: "x" }).code).toBe("StepLinesOutOfRange");
    expect(refused(project(), { type: "addStep", file: "nope.rs", text: "x" }).code).toBe("UnknownFile");
    expect(refused(project(), { type: "addStep", file: "src/main.rs", text: "  " }).code).toBe("InvalidValue");
    expect(refused(project(), { type: "addStep", id: "s1", file: "src/main.rs", text: "x" }).code).toBe("InvalidValue");
  });

  it("edits a step, and clears its lines when it moves to another file", () => {
    const moved = ok(project(), { type: "editStep", id: "s1", patch: { file: "tests/two.rs" } }).project.steps[0];
    expect(moved).toMatchObject({ file: "tests/two.rs", ranges: [] });
    expect(refused(project(), { type: "editStep", id: "s1", patch: { ranges: [[1, 99]] } }).code).toBe("StepLinesOutOfRange");
    expect(refused(project(), { type: "editStep", id: "zz", patch: {} }).code).toBe("UnknownStep");
  });

  it("reorders and removes steps", () => {
    expect(ok(project(), { type: "moveStep", id: "s3", index: 0 }).project.steps.map((s) => s.id)).toEqual(["s3", "s1", "s2"]);
    expect(ok(project(), { type: "moveStep", id: "s1", index: 99 }).project.steps.map((s) => s.id)).toEqual(["s2", "s3", "s1"]);
    expect(ok(project(), { type: "removeStep", id: "s2" }).project.steps.map((s) => s.id)).toEqual(["s1", "s3"]);
  });
});

describe("importing", () => {
  const incoming = [{ path: "src/queue.rs", text: "new" }, { path: "src/extra.rs", text: "x" }];

  it("skips, replaces or renames a file that is already there", () => {
    expect(ok(project(), { type: "importFiles", files: incoming, conflicts: "skip" }).project.files.find((f) => f.path === "src/queue.rs")?.code).toBe(lines(30));
    expect(ok(project(), { type: "importFiles", files: incoming, conflicts: "replace" }).project.files.find((f) => f.path === "src/queue.rs")?.code).toBe("new");
    const renamed = ok(project(), { type: "importFiles", files: incoming, conflicts: "rename" }).project.files.map((f) => f.path);
    expect(renamed).toContain("src/queue-copy.rs");
    expect(renamed).toContain("src/extra.rs");
  });

  it("refuses the whole import when it would pass the limits", () => {
    const many = Array.from({ length: MAX_FILES }, (_, i) => ({ path: `i${i}.rs`, text: "x" }));
    expect(refused(project(), { type: "importFiles", files: many, conflicts: "skip" }).code).toBe("OverLimit");
  });
});

describe("a batch", () => {
  it("applies all of its commands, or none", () => {
    const p = project();
    const good = applyAll(p, [
      { type: "createFile", path: "src/lib.rs" },
      { type: "addStep", file: "src/lib.rs", text: "Hello." },
    ]);
    expect(good.ok && good.project.steps.at(-1)?.file).toBe("src/lib.rs");

    const bad = applyAll(p, [
      { type: "createFile", path: "src/lib.rs" },
      { type: "renameEntry", path: "nope.rs", to: "x.rs" },
    ]);
    expect(bad).toMatchObject({ ok: false, index: 1, error: { code: "UnknownFile" } });
    expect(p).toEqual(project());
  });
});

describe("the id of the next step", () => {
  it("goes past the highest id, so it is not one a step already has after a removal in the middle", () => {
    const steps = [
      { id: "s1", file: "a", ranges: [], text: "x" },
      { id: "s3", file: "a", ranges: [], text: "x" },
    ];
    expect(nextStepId(steps)).toBe("s4");
    expect(nextStepId([])).toBe("s1");
  });
});
