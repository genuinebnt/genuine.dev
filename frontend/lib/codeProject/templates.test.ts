import { describe, expect, it } from "vitest";
import { MAX_BYTES, pathProblem, projectBytes } from "./model";
import { checkProject } from "./problems";
import { crateName, startProject, TEMPLATES } from "./templates";

describe("templates", () => {
  it.each(TEMPLATES.filter((t) => !t.asksForFile))("$id makes a project that passes its own checks", (template) => {
    const result = startProject(template, "msqueue");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { project } = result;
    expect(project.files.every((f) => pathProblem(f.path) === null)).toBe(true);
    expect(project.files.some((f) => f.path === project.entry)).toBe(true);
    expect(project.steps).toHaveLength(1);
    expect(checkProject(project).filter((p) => p.severity === "error")).toEqual([]);
    expect(projectBytes(project)).toBeLessThan(MAX_BYTES);
  });

  it("names the package after the title", () => {
    const rust = TEMPLATES.find((t) => t.id === "rust-bin")!;
    const result = startProject(rust, "The Michael–Scott queue");
    expect(result.ok && result.project.files[0].code).toContain('name = "the-michael-scott-queue"');
  });

  it("asks a blank project for a usable first file name", () => {
    const blank = TEMPLATES.find((t) => t.id === "blank")!;
    expect(startProject(blank, "x", "../oops").ok).toBe(false);
    const ok = startProject(blank, "x", "notes/a.md");
    expect(ok.ok && ok.project.entry).toBe("notes/a.md");
  });

  it("falls back to a valid crate name", () => {
    expect(crateName("2fast")).toBe("p-2fast");
    expect(crateName("—")).toBe("project");
  });
});
