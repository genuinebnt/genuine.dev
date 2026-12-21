/**
 * "Fix its arguments" on a selected directive block (AGENT-PLAN §64.1 S7): the renderer's linter (W11) decides what is
 * wrong, its deterministic mends are applied first, and only what is left goes to the assistant. Pure over the two
 * renderer calls it needs, so the plan is tested with a fake.
 */
import type { DirectiveIssue, MendedDirectives } from "./renderWasm";

export type DirectiveLinter = {
  render: (markdown: string) => { directives: DirectiveIssue[] };
  mendDirectives: (markdown: string, line?: number) => MendedDirectives;
};

export type FixPlan =
  /** The block has no problem the linter reports. */
  | { kind: "clean" }
  /** Rules fix everything: the block's new Markdown, and how many problems that settled. */
  | { kind: "mend"; markdown: string; mended: number }
  /** Rules fix some or none; the assistant repairs what is left of `markdown`, told the problems. */
  | { kind: "assist"; markdown: string; mended: number; problems: string[] };

// A note is advice, except a missing argument the rules can fill in: that is a problem with a fix.
const reportable = (issue: DirectiveIssue) => issue.severity !== "note" || issue.remedy === "mend";

/** What to do about the problems in one directive block's Markdown. */
export function planDirectiveFix(source: string, linter: DirectiveLinter): FixPlan {
  const found = linter.render(source).directives.filter(reportable);
  if (found.length === 0) return { kind: "clean" };
  const mended = linter.mendDirectives(source);
  const markdown = mended.mended > 0 && mended.markdown !== source ? mended.markdown : source;
  const left = markdown === source ? found : mended.left.filter(reportable);
  if (left.length === 0) return { kind: "mend", markdown, mended: mended.mended };
  return { kind: "assist", markdown, mended: markdown === source ? 0 : mended.mended, problems: left.map((issue) => `line ${issue.line}: ${issue.title}. ${issue.detail}`.trim()) };
}

/** What the assistant is told when rules could not settle every problem. */
export function repairInstruction(problems: string[]): string {
  return `Repair this block so it renders with no problems. The renderer reports:\n${problems.map((problem) => `- ${problem}`).join("\n")}\nFix only its syntax and structure (directive names, arguments, required child blocks, closing fences); keep what it says.`;
}
