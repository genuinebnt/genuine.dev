import { describe, expect, it } from "vitest";
import { apply } from "./commands";
import { newFile } from "./model";
import { indexAfterMove, stepFromLines, stepIdAt } from "./steps";

const project = { title: "p", entry: null, files: [newFile("a.rs", "1\n2\n3\n4")], steps: [{ id: "s1", file: "a.rs", ranges: [[1, 1]] as const, text: "first" }] };

describe("stepFromLines", () => {
  it("points a new last step at the selected lines", () => {
    const command = stepFromLines(project, "a.rs", { fromLine: 2, toLine: 3 });
    expect(command).toMatchObject({ type: "addStep", id: "s2", file: "a.rs", ranges: [[2, 3]] });
    const result = apply(project, command!);
    expect(result.ok && result.project.steps.map((s) => s.ranges[0])).toEqual([[1, 1], [2, 3]]);
  });

  it("cuts lines past the end of the file", () => {
    expect(stepFromLines(project, "a.rs", { fromLine: 3, toLine: 99 })).toMatchObject({ ranges: [[3, 4]] });
    expect(stepFromLines(project, "a.rs", { fromLine: 9, toLine: 9 })).toMatchObject({ ranges: [[4, 4]] });
  });

  it("makes nothing for a file the project does not have", () => {
    expect(stepFromLines(project, "x.rs", { fromLine: 1, toLine: 1 })).toBeNull();
  });
});

describe("stepIdAt", () => {
  it("numbers from one by position", () => {
    expect(stepIdAt(0)).toBe("s1");
    expect(stepIdAt(4)).toBe("s5");
  });
});

describe("indexAfterMove", () => {
  it("follows the step that moved and shifts the ones it passed", () => {
    // Move step 1 to position 3 of 5: the others between slide up one.
    expect([0, 1, 2, 3, 4].map((i) => indexAfterMove(i, 1, 3))).toEqual([0, 3, 1, 2, 4]);
    // And back the other way.
    expect([0, 1, 2, 3, 4].map((i) => indexAfterMove(i, 3, 1))).toEqual([0, 2, 3, 1, 4]);
  });
});
