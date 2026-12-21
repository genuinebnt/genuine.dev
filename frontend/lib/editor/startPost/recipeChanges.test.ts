import { describe, expect, it } from "vitest";
import { changeFor, changeProblem, withChanges } from "./recipeChanges";
import { RECIPES } from "./recipes";

const tutorial = RECIPES.find((recipe) => recipe.id === "tutorial")!;

describe("recipe changes", () => {
  it("leaves a recipe nobody changed as shipped", () => {
    expect(withChanges({ kinds: {} })).toEqual(RECIPES);
  });

  it("replaces the outline's headings and adds each extra need as a heading rule", () => {
    const [changed] = withChanges({ kinds: { tutorial: { skeleton: ["Goal", "Steps"], extra_needs: ["Troubleshooting"] } } });
    expect(changed.skeleton).toEqual(["Goal", "Steps"]);
    expect(changed.needs.at(-1)).toMatchObject({ label: "Troubleshooting", check: { kind: "heading", words: ["troubleshooting"] } });
    expect(changed.needs.length).toBe(tutorial.needs.length + 1);
  });

  it("keeps the shipped headings when only the needs changed", () => {
    expect(changeFor(tutorial, tutorial.skeleton, ["Troubleshooting"])).toEqual({ skeleton: [], extra_needs: ["Troubleshooting"] });
    expect(withChanges({ kinds: { tutorial: { skeleton: [], extra_needs: ["Troubleshooting"] } } })[0].skeleton).toEqual(tutorial.skeleton);
  });

  it("saves nothing when the lists are the shipped ones", () => {
    expect(changeFor(tutorial, [...tutorial.skeleton], [])).toBeNull();
  });

  it("refuses a one-heading outline, too many lines and a long line", () => {
    expect(changeProblem(["Only"], [])).toMatch(/two headings/);
    expect(changeProblem(["a", "b"], ["1", "2", "3", "4", "5", "6", "7"])).toMatch(/extra needs/);
    expect(changeProblem(["a", "x".repeat(61)], [])).toMatch(/60/);
    expect(changeProblem(["a", "b"], [])).toBeNull();
  });
});
