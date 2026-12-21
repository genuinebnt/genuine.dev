/**
 * The owner's changes to the shipped recipes ("Edit this recipe", board A1). Only the changes are stored, so a recipe
 * that was never touched keeps following the shipped one. A change is the outline's headings and extra things the
 * kind needs, each met by a heading that says it: a rule the done meter can measure, never a guess.
 */
import { authed } from "../../admin/client";
import { RECIPES, type PostKindId, type Recipe } from "./recipes";

export type RecipeChange = { skeleton: string[]; extra_needs: string[] };
export type RecipeChanges = { kinds: Partial<Record<PostKindId, RecipeChange>> };

export const NO_CHANGES: RecipeChanges = { kinds: {} };
export const MAX_HEADINGS = 10;
export const MAX_EXTRA_NEEDS = 6;
export const MAX_LINE = 60;

const clean = (lines: string[]): string[] => lines.map((line) => line.trim()).filter(Boolean);

/** The shipped recipes with the owner's changes laid over them. */
export function withChanges(changes: RecipeChanges): Recipe[] {
  return RECIPES.map((recipe) => {
    const change = changes.kinds[recipe.id];
    if (!change) return recipe;
    const skeleton = clean(change.skeleton);
    const extras = clean(change.extra_needs).map((label) => ({ id: `extra:${label.toLowerCase()}`, label, check: { kind: "heading" as const, words: [label.toLowerCase()] } }));
    return { ...recipe, skeleton: skeleton.length >= 2 ? skeleton : recipe.skeleton, needs: [...recipe.needs, ...extras], needsCopy: recipe.needsCopy && extras.length ? [...recipe.needsCopy, ...extras.map((extra) => extra.label)] : recipe.needsCopy };
  });
}

/** What would be saved for a kind: nothing when the lists are the shipped ones. */
export function changeFor(recipe: Recipe, skeleton: string[], extraNeeds: string[]): RecipeChange | null {
  const headings = clean(skeleton);
  const extras = clean(extraNeeds);
  const sameHeadings = headings.length === recipe.skeleton.length && headings.every((heading, at) => heading === recipe.skeleton[at]);
  if (sameHeadings && extras.length === 0) return null;
  return { skeleton: sameHeadings ? [] : headings, extra_needs: extras };
}

/** Why a draft of the lists cannot be saved yet; null when it can. */
export function changeProblem(skeleton: string[], extraNeeds: string[]): string | null {
  const headings = clean(skeleton);
  if (headings.length < 2) return "An outline needs at least two headings.";
  if (headings.length > MAX_HEADINGS) return `At most ${MAX_HEADINGS} headings.`;
  if (clean(extraNeeds).length > MAX_EXTRA_NEEDS) return `At most ${MAX_EXTRA_NEEDS} extra needs.`;
  if ([...headings, ...clean(extraNeeds)].some((line) => line.length > MAX_LINE)) return `Each line is at most ${MAX_LINE} characters.`;
  return null;
}

export async function fetchRecipeChanges(): Promise<RecipeChanges> {
  const saved = (await (await authed("/api/admin/post-recipes")).json()) as Partial<RecipeChanges>;
  return { kinds: saved.kinds ?? {} };
}

/** Rejects with the server's reason. */
export async function saveRecipeChanges(changes: RecipeChanges): Promise<void> {
  await authed("/api/admin/post-recipes", { method: "PUT", body: JSON.stringify(changes) });
}
