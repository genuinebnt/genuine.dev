/**
 * The optional AI layer: asks the configured provider which motif fits one article, then
 * validates the answer through `parseCover`. Nothing from the model reaches the page except
 * a library motif and an integer seed; the one-line reason is plain text, length-capped.
 */
import { COVER_LIBRARY } from "./library";
import { parseCover } from "./schema";
import type { CoverSpec } from "./spec";
import type { CoverContext } from "./suggest";

const BODY_EXCERPT = 1800;
const REASON_LIMIT = 140;

/** The task, which is all the instruction carries: the options are data and go with the article. */
export const COVER_INSTRUCTION = [
  "Choose the one cover animation that best illustrates the central idea this specific article explains, not just its subject area. The topic family (rust, dist, sec, db, sys, cmp, alg, ds, hash, conc, test) is only a hint; pick from any family. Pick from the options listed after the article.",
  'Answer with JSON only: {"motif": "<option>", "seed": <integer 0-4294967295>, "why": "<one short sentence naming the idea it shows>"}.',
].join("\n");

/** The 349 options, one per line. They were once part of the instruction, which the server refuses past its limit. */
export const COVER_OPTIONS = ["Options:", ...COVER_LIBRARY.map((entry) => `- ${entry.id}: ${entry.idea}`)].join("\n");

/** The article text sent along with the instruction: title, headings, then an excerpt. */
export function coverPromptText(context: CoverContext): string {
  return [
    `Title: ${context.title}`,
    context.summary && `Summary: ${context.summary}`,
    context.headings.length ? `Headings:\n${context.headings.slice(0, 20).join("\n")}` : "",
    context.codeLanguages.length ? `Code languages: ${context.codeLanguages.join(", ")}` : "",
    context.body && `Excerpt:\n${context.body.replace(/\s+/g, " ").trim().slice(0, BODY_EXCERPT)}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const BRIEF_LIMIT = 300;

/** What the author asked the cover to show, as a line of the prompt; empty when they asked for nothing. It steers the choice only: the answer is still checked against the catalogue. */
export function coverBriefText(brief: string): string {
  const asked = brief.replace(/\s+/g, " ").trim().slice(0, BRIEF_LIMIT);
  return asked ? `The author asks for: ${asked}. Choose the option that fits this best, then the article.` : "";
}

/** The motif and reason in a model answer, or `null` when it did not follow the schema. */
export function parseCoverAnswer(answer: string): { spec: CoverSpec; reason: string } | null {
  const json = answer.match(/\{[\s\S]*\}/)?.[0];
  if (!json) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  const spec = parseCover(parsed);
  if (!spec) return null;
  const why = (parsed as { why?: unknown }).why;
  const reason = typeof why === "string" ? why.replace(/[<>\n\r]/g, " ").trim().slice(0, REASON_LIMIT) : "";
  return { spec, reason: reason || "Suggested by AI" };
}
