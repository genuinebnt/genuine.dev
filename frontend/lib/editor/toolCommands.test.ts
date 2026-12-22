import { describe, expect, it } from "vitest";
import { toolHint } from "./toolCommands";
import { toolById } from "./tools";

describe("toolHint", () => {
  it("says what a tool makes and what it costs before what it does", () => {
    const tool = toolById("rewrite");
    expect(tool && toolHint(tool)).toMatch(/^a diff, one small call · Rewrite: /);
  });
});
