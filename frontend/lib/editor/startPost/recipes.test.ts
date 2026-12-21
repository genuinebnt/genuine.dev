import { describe, expect, it } from "vitest";
import { doneMeter, presentCount, recipeOf, RECIPES } from "./recipes";
import { checkPromise } from "./promise";
import { parseSections } from "./sections";

const filler = (words: number) => Array.from({ length: words }, () => "word").join(" ");

describe("the done meter", () => {
  const post = [
    "## What happened",
    "",
    `On Tuesday the alert fired. ${filler(30)}`,
    "",
    "## Timeline",
    "",
    `09:12 the alert fired. 09:40 epoch 912. ${filler(30)}`,
    "",
    "```text",
    "epoch 912",
    "```",
    "",
    "## Cause",
    "",
    "One thread.",
  ].join("\n");

  it("measures a post-mortem draft need by need: present, partial for a heading with little under it, and missing", () => {
    const results = doneMeter(recipeOf("post-mortem"), post, null);
    expect(results.map((result) => [result.need.id, result.state, result.where])).toEqual([
      ["timeline", "present", "§1"],
      ["cause", "partial", "§3"],
      ["differently", "missing", null],
      ["promise", "unchecked", null],
      ["code", "present", "§2"],
    ]);
    expect(presentCount(results)).toBe(2);
  });

  it("needs times in the timeline, not only a heading", () => {
    const noTimes = "## Timeline\n\nIt was a long morning. " + filler(40);
    expect(doneMeter(recipeOf("post-mortem"), noTimes, null)[0].state).toBe("missing");
  });

  it("reads the promise need from the promise check once it has run, and not before", () => {
    const need = (delivers: boolean | null) => doneMeter(recipeOf("explainer"), post, delivers === null ? null : { delivers }).find((result) => result.need.id === "promise")!.state;
    expect([need(null), need(true), need(false)]).toEqual(["unchecked", "present", "missing"]);
  });

  it("does not count a heading inside a code fence", () => {
    expect(parseSections("```\n## Not a heading\n```\n\n## Real\n\ntext").map((section) => section.heading)).toEqual([null, "Real"]);
  });

  it("has six kinds, each with a skeleton, needs, and a promise need last or beside the others", () => {
    expect(RECIPES.map((recipe) => recipe.id)).toEqual(["tutorial", "post-mortem", "benchmark", "deep-dive", "comparison", "explainer"]);
    for (const recipe of RECIPES) {
      expect(recipe.skeleton.length).toBeGreaterThanOrEqual(4);
      expect(recipe.needs.some((need) => need.check.kind === "promise")).toBe(true);
    }
  });
});

describe("the promise nudge", () => {
  it("accepts a sentence that starts with what the reader does", () => {
    const check = checkPromise("tell a stale hazard pointer from a live one, and fix the leak in their own reclaimer.");
    expect(check).toMatchObject({ tone: "good", good: true });
  });

  it("nudges a topic, once, without blocking", () => {
    const check = checkPromise("A look at memory reclamation");
    expect(check.tone).toBe("vague");
    expect(check.nudge).toContain("what the post is about");
  });

  it("says nothing for an empty field and flags more than one sentence or too many characters", () => {
    expect(checkPromise("  ")).toMatchObject({ tone: "empty", nudge: null });
    expect(checkPromise("Fix it. Then ship it.").tone).toBe("many");
    expect(checkPromise(`fix ${"x".repeat(150)}`).tone).toBe("long");
  });
});
