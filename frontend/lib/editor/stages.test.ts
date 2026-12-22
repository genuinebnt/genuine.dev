import { beforeEach, describe, expect, it, vi } from "vitest";
import { rememberStage, STAGE_TOOLS, stageFor, stageOf } from "./stages";
import { TOOLS } from "./tools";

describe("STAGE_TOOLS", () => {
  const listed = Object.values(STAGE_TOOLS).flat().map((tool) => tool.id);

  it("lists every whole-post tool of the registry, since the Tools tab no longer does", () => {
    for (const tool of TOOLS.filter((one) => one.places === "document")) expect(listed, tool.id).toContain(tool.id);
  });

  it("lists each tool in one stage", () => {
    expect(new Set(listed).size).toBe(listed.length);
    expect(stageOf("tldr")?.label).toBe("Publish");
  });
});

describe("the stage a post opens on", () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  });

  it("is the one last used in that post, and Draft for any other", () => {
    rememberStage("queues", "revise");
    rememberStage("queues", "check");
    expect(stageFor("queues")).toBe("check");
    expect(stageFor("caches")).toBe("draft");
  });

  it("is Draft when what was remembered cannot be read", () => {
    localStorage.setItem("editor-ai-stage", '[["queues","gone"],7]');
    expect(stageFor("queues")).toBe("draft");
    localStorage.setItem("editor-ai-stage", "{");
    expect(stageFor("queues")).toBe("draft");
  });

  it("is not kept for a post with no address yet", () => {
    rememberStage("", "publish");
    expect(stageFor("")).toBe("draft");
  });
});
