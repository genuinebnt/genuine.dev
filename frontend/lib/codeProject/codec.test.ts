import { describe, expect, it } from "vitest";
import { fromWire, toWire } from "./codec";

const wire = {
  project: {
    title: "msqueue",
    entry: "src/main.rs",
    repo: "acme/msqueue" as string | null,
    repoPath: "demo" as string | null,
    files: [
      { path: "src/main.rs", language: "rust", code: "fn main() {}", highlight: [[1, 1]] as [number, number][], ins: [], del: [], extra: "" },
      { path: "src/queue.rs", language: "", code: "x", highlight: [], ins: [[1, 1]] as [number, number][], del: [], extra: 'wrap="true"' },
    ],
    steps: [
      { file: "src/main.rs", ranges: [[1, 1]] as [number, number][], text: "Start.", color: null },
      { file: "src/queue.rs", ranges: [], text: "Then.", color: 3 as number | null },
    ],
  },
  problems: ["a problem"],
};

describe("the wire codec", () => {
  it("gives steps ids by position and keeps everything else", () => {
    const { project, problems } = fromWire(wire);
    expect(project.steps.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(project.files[1].extra).toBe('wrap="true"');
    expect(problems).toEqual(["a problem"]);
  });

  it("writes back what it read, without the ids", () => {
    expect(toWire(fromWire(wire).project)).toEqual(wire.project);
  });
});
