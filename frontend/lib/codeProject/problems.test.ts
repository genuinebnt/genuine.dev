import { describe, expect, it } from "vitest";
import { apply } from "./commands";
import { newFile, type CodeProject } from "./model";
import { checkProject, clampRanges } from "./problems";

const base: CodeProject = {
  title: "t",
  files: [newFile("a.rs", "1\n2\n3"), newFile("b.rs", "x")],
  steps: [{ id: "s1", file: "a.rs", ranges: [[2, 5]], text: "A." }],
  entry: null,
};

describe("checkProject", () => {
  it("is empty for a sound project", () => {
    expect(checkProject({ ...base, steps: [{ id: "s1", file: "a.rs", ranges: [[1, 3]], text: "A." }] })).toEqual([]);
  });

  it("flags a step past the end of its file, with a fix that is a command", () => {
    const [problem] = checkProject(base);
    expect(problem).toMatchObject({ kind: "stepLinesPastEnd", stepId: "s1", line: 3 });
    expect(problem.message).toBe("Step 1 points past the end of a.rs, which has 3 lines");
    const fixed = apply(base, problem.fix!.command);
    expect(fixed.ok && fixed.project.steps[0].ranges).toEqual([[2, 3]]);
    expect(fixed.ok && checkProject(fixed.project)).toEqual([]);
  });

  it("flags a step whose file is gone", () => {
    const broken: CodeProject = { ...base, files: [base.files[0]], steps: [{ id: "s1", file: "gone.rs", ranges: [], text: "A." }] };
    expect(checkProject(broken).map((p) => p.kind)).toEqual(["stepFileMissing"]);
  });

  it("flags a project of one file only when no steps lead through it", () => {
    const alone: CodeProject = { ...base, files: [base.files[0]], steps: [] };
    expect(checkProject(alone).map((p) => p.kind)).toEqual(["singleFile"]);
  });

  it("flags marker lines past the end and offers to trim them", () => {
    const marked: CodeProject = { ...base, steps: [], files: [{ ...base.files[0], ins: [[2, 9]] }, base.files[1]] };
    const [problem] = checkProject(marked);
    expect(problem.kind).toBe("markerLinesPastEnd");
    const fixed = apply(marked, problem.fix!.command);
    expect(fixed.ok && fixed.project.files[0].ins).toEqual([[2, 3]]);
  });
});

describe("clampRanges", () => {
  it("cuts ranges to the file and drops those that start past it", () => {
    expect(clampRanges([[1, 2], [3, 9], [8, 9]], 5)).toEqual([[1, 2], [3, 5]]);
  });
});
