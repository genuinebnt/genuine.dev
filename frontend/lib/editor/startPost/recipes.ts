/**
 * The post kinds "Start a post" offers (docs/AGENT-PLAN.md §68.1, N4) as data: a skeleton of headings, what the kind needs,
 * and for each need a rule that looks at the draft. The done meter beside the outline runs the rules, so "what is missing"
 * is measured, not guessed; a need the rules cannot see says so (`unchecked`) rather than passing.
 */
import { parseSections, wordCount, type DraftSection } from "./sections";

export type PostKindId = "tutorial" | "post-mortem" | "benchmark" | "deep-dive" | "comparison" | "explainer";

/** A closed set of rules over the draft's Markdown. `promise` reads the last promise check instead of the text. */
export type NeedCheck =
  | { kind: "heading"; words: string[] }
  | { kind: "pattern"; source: string }
  | { kind: "fence" }
  | { kind: "table" }
  | { kind: "links"; min: number }
  | { kind: "promise" }
  | { kind: "all"; of: NeedCheck[] }
  | { kind: "any"; of: NeedCheck[] };

export type Need = { id: string; label: string; check: NeedCheck };

export type Recipe = {
  id: PostKindId;
  name: string;
  blurb: string;
  /** The headings of the outline the kind starts from. */
  skeleton: string[];
  /** Plain-words bullets on the kind's card ("This kind needs"); only the three cards that open show them. */
  needsCopy?: string[];
  needs: Need[];
};

const PROMISE: Need = { id: "promise", label: "Promise delivered in the ending", check: { kind: "promise" } };
const FENCE: Need = { id: "code", label: "A code block that runs", check: { kind: "fence" } };

export const RECIPES: Recipe[] = [
  {
    id: "tutorial",
    name: "Tutorial",
    blurb: "Follow along and end with something that runs.",
    skeleton: ["What you will build", "Before you start", "Steps", "Check that it works", "Where to go next"],
    needsCopy: ["Versions and prerequisites up front", "Numbered steps, one runnable block each", "Expected output after each step"],
    needs: [
      { id: "versions", label: "Versions and prerequisites", check: { kind: "all", of: [{ kind: "heading", words: ["before you start", "prerequisite", "requirement", "setup"] }, { kind: "pattern", source: "\\b\\d+\\.\\d+(\\.\\d+)?\\b" }] } },
      { id: "steps", label: "Numbered steps", check: { kind: "pattern", source: "^\\s*1[.)] " } },
      FENCE,
      { id: "output", label: "Expected output", check: { kind: "pattern", source: "(you should see|expected output|output:|prints)" } },
      PROMISE,
    ],
  },
  {
    id: "post-mortem",
    name: "Post-mortem",
    blurb: "What broke, why, and what you would change.",
    skeleton: ["What happened", "Timeline", "Cause", "Fix and test", "What I would do differently"],
    needsCopy: ["A timeline with times", "The cause, stated once, plainly", "\"What I would do differently\""],
    needs: [
      { id: "timeline", label: "Timeline with times", check: { kind: "all", of: [{ kind: "heading", words: ["timeline", "what happened"] }, { kind: "pattern", source: "\\b\\d{1,2}:\\d{2}\\b" }] } },
      { id: "cause", label: "The cause, stated once", check: { kind: "heading", words: ["cause", "why it happened", "root"] } },
      { id: "differently", label: "\"What I would do differently\"", check: { kind: "heading", words: ["differently", "next time", "lessons", "what i would change"] } },
      PROMISE,
      FENCE,
    ],
  },
  {
    id: "benchmark",
    name: "Benchmark",
    blurb: "Numbers a reader can reproduce.",
    skeleton: ["Question", "Machine and method", "Results", "What this does not show", "How to rerun it"],
    needsCopy: ["Machine, versions and method", "The raw numbers, not only a chart", "One caveat about what it does not show"],
    needs: [
      { id: "method", label: "Machine, versions and method", check: { kind: "heading", words: ["method", "machine", "setup", "environment"] } },
      { id: "numbers", label: "The raw numbers", check: { kind: "any", of: [{ kind: "table" }, { kind: "pattern", source: "(\\d+(\\.\\d+)?\\s?(ms|µs|ns|s|mb|gb|ops/s|%)[\\s\\S]*){3}" }] } },
      { id: "caveat", label: "One caveat", check: { kind: "heading", words: ["caveat", "does not show", "limits", "limitations"] } },
      FENCE,
      PROMISE,
    ],
  },
  {
    id: "deep-dive",
    name: "Deep dive",
    blurb: "How one thing works, from the inside.",
    skeleton: ["The problem", "How it works", "Where it breaks", "What to remember"],
    needs: [
      { id: "mechanism", label: "How it works", check: { kind: "heading", words: ["how it works", "inside", "under the hood", "mechanism"] } },
      { id: "tradeoff", label: "Where it breaks or costs", check: { kind: "heading", words: ["breaks", "trade", "cost", "limit", "failure"] } },
      FENCE,
      { id: "references", label: "Two references", check: { kind: "links", min: 2 } },
      PROMISE,
    ],
  },
  {
    id: "comparison",
    name: "Comparison",
    blurb: "Two or three options, judged on stated criteria.",
    skeleton: ["What we compare", "Criteria", "The options", "Verdict"],
    needs: [
      { id: "criteria", label: "Stated criteria", check: { kind: "heading", words: ["criteria", "how we compare", "what matters"] } },
      { id: "table", label: "The options side by side", check: { kind: "table" } },
      { id: "verdict", label: "A verdict", check: { kind: "heading", words: ["verdict", "recommendation", "which one", "conclusion"] } },
      PROMISE,
    ],
  },
  {
    id: "explainer",
    name: "Explainer",
    blurb: "One idea, built up from what the reader already knows.",
    skeleton: ["The idea in one sentence", "What you already know", "Building it up", "An example", "What to read next"],
    needs: [
      { id: "definition", label: "The idea in one sentence", check: { kind: "heading", words: ["in one sentence", "the idea", "what is"] } },
      { id: "example", label: "A worked example", check: { kind: "any", of: [{ kind: "heading", words: ["example"] }, { kind: "fence" }] } },
      PROMISE,
    ],
  },
];

export const recipeOf = (id: PostKindId): Recipe => RECIPES.find((recipe) => recipe.id === id) ?? RECIPES[0];

export const isPostKind = (value: unknown): value is PostKindId => RECIPES.some((recipe) => recipe.id === value);

/** present: the draft has it; partial: it has the heading and little under it; missing; unchecked: the rule needs a promise check that has not run. */
export type NeedState = "present" | "partial" | "missing" | "unchecked";

export type NeedResult = { need: Need; state: NeedState; /** `§2`: the section that satisfies it, when one does. */ where: string | null };

/** What the promise check said about the ending, if it has run. */
export type PromiseResult = { delivers: boolean } | null;

const PARTIAL_WORDS = 25;

type Verdict = { state: NeedState; section: number | null };

function lookAt(check: NeedCheck, body: string, sections: DraftSection[], promise: PromiseResult): Verdict {
  switch (check.kind) {
    case "heading": {
      const at = sections.findIndex((section) => section.heading && check.words.some((word) => section.heading!.toLowerCase().includes(word)));
      if (at < 0) return { state: "missing", section: null };
      return { state: wordCount(sections[at].body) >= PARTIAL_WORDS ? "present" : "partial", section: at };
    }
    case "pattern": {
      const found = new RegExp(check.source, "im").test(body);
      return { state: found ? "present" : "missing", section: found ? sectionOfMatch(check.source, sections) : null };
    }
    case "fence":
      return { state: /^\s*```/m.test(body) ? "present" : "missing", section: sectionOfMatch("^\\s*```", sections) };
    case "table":
      return { state: /^\s*\|.+\|\s*\n\s*\|[\s:|-]+\|/m.test(body) ? "present" : "missing", section: null };
    case "links":
      return { state: (body.match(/\]\(https?:\/\//g) ?? []).length >= check.min ? "present" : "missing", section: null };
    case "promise":
      return promise === null ? { state: "unchecked", section: null } : { state: promise.delivers ? "present" : "missing", section: sections.length ? sections.length - 1 : null };
    case "all": {
      const parts = check.of.map((part) => lookAt(part, body, sections, promise));
      const worst = parts.find((part) => part.state === "missing") ?? parts.find((part) => part.state === "unchecked") ?? parts.find((part) => part.state === "partial");
      return worst ?? { state: "present", section: parts.find((part) => part.section !== null)?.section ?? null };
    }
    case "any": {
      const parts = check.of.map((part) => lookAt(part, body, sections, promise));
      return parts.find((part) => part.state === "present") ?? parts.find((part) => part.state === "partial") ?? parts[0];
    }
  }
}

function sectionOfMatch(source: string, sections: DraftSection[]): number | null {
  const pattern = new RegExp(source, "im");
  const at = sections.findIndex((section) => pattern.test(section.body));
  return at < 0 ? null : at;
}

/** Each need of the kind against the draft, in the recipe's order. */
export function doneMeter(recipe: Recipe, markdown: string, promise: PromiseResult): NeedResult[] {
  const sections = parseSections(markdown);
  return recipe.needs.map((need) => {
    const verdict = lookAt(need.check, markdown, sections, promise);
    return { need, state: verdict.state, where: verdict.section === null ? null : `§${verdict.section + 1}` };
  });
}

export const presentCount = (results: NeedResult[]): number => results.filter((result) => result.state === "present").length;
