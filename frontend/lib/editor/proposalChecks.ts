/**
 * The checks a model's proposal must pass before its card is shown (AGENT-PLAN §34 W12): a new Mermaid diagram is read by
 * Mermaid's own parser, new runnable code is run in the sandbox, and a new toy is tried in its sealed frame. A proposal that fails goes back to the model with the
 * reason, and one that still fails is never shown.
 */
import type { ProposalReport } from "../admin/client";
import type { Tried } from "../toy/trial";
import type { MermaidLint } from "./rustTypes";

export type ProposalChecks = {
  /** Markdown to the HTML the reader would get. */
  render: (markdown: string) => string;
  lint: (source: string) => Promise<MermaidLint>;
  /** Runs what `proposed` makes runnable and `replaced` did not. */
  run: (proposed: string, replaced: string) => Promise<ProposalReport>;
  /** Uses a toy the way a reader would. */
  tryToy: (source: string) => Promise<Tried>;
  /** What the answer did that the ask does not allow, in words for the model; `null` when it kept to it. */
  keptTo?: (proposed: string) => string | null;
};

export type Checking = "diagram" | "demo" | "toy";

export type CheckResult =
  /** `passed` says what was checked, in words for the card; empty when there was nothing to check. */
  { ok: true; passed: string[] } | { ok: false; what: Checking | "block"; why: string; retryable: boolean };

const unescapeHtml = (text: string) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#10;/g, "\n").replace(/&amp;/g, "&");

/** The sources the page's Mermaid would draw, read from the renderer's HTML so every directive and nesting is covered. */
export function mermaidSources(html: string): string[] {
  return [...html.matchAll(/<pre class="mermaid">([\s\S]*?)<\/pre>/g)].map((match) => unescapeHtml(match[1]));
}

/** The toys in the renderer's HTML, as their frames get them. */
export function toySources(html: string): string[] {
  return [...html.matchAll(/\sdata-toy="([^"]*)"/g)].map((match) => unescapeHtml(match[1]));
}

/** Why a diagram `proposed` writes, and `replaced` did not hold, cannot be read; `null` when each can. */
export async function diagramProblem(proposed: string, replaced: string, { render, lint }: Pick<ProposalChecks, "render" | "lint">, onStep?: () => void): Promise<{ problem: string | null; checked: number }> {
  // What the replaced text already drew is the author's: only a diagram the proposal writes is held to the check.
  const already = new Set(mermaidSources(render(replaced)));
  const written = mermaidSources(render(proposed)).filter((source) => !already.has(source));
  if (written.length > 0) onStep?.();
  for (const source of written) {
    const read = await lint(source);
    if (!read.ok) return { problem: `Mermaid cannot read it: ${read.message}`, checked: written.length };
  }
  return { problem: null, checked: written.length };
}

export async function checkProposed(proposed: string, replaced: string, checks: ProposalChecks, onStep?: (what: Checking) => void): Promise<CheckResult> {
  const strayed = checks.keptTo?.(proposed);
  if (strayed) return { ok: false, what: "block", why: strayed, retryable: true };
  const html = checks.render(proposed);
  const passed: string[] = [];
  const diagrams = await diagramProblem(proposed, replaced, checks, () => onStep?.("diagram"));
  if (diagrams.problem) return { ok: false, what: "diagram", why: diagrams.problem, retryable: true };
  if (diagrams.checked > 0) passed.push("Mermaid checked");
  const already = new Set(toySources(checks.render(replaced)));
  const toys = toySources(html).filter((source) => !already.has(source));
  if (toys.length > 0) onStep?.("toy");
  for (const source of toys) {
    const { problem } = await checks.tryToy(source);
    if (problem) return { ok: false, what: "toy", why: problem, retryable: true };
  }
  if (toys.length > 0) passed.push("tried on a small phone, with the keyboard and with animation off");
  if (/\sdata-run="/.test(html)) {
    onStep?.("demo");
    const report = await checks.run(proposed, replaced);
    if (report.problem) return { ok: false, what: "demo", why: report.problem.why, retryable: report.problem.kind === "fails" };
    if (report.ran > 0) passed.push(report.ran === 1 ? "ran in the sandbox, passed" : `${report.ran} blocks ran in the sandbox, passed`);
  }
  return { ok: true, passed };
}

/** How many times a failing answer is handed back before the proposal is given up. */
export const MAX_CORRECTIONS = 2;

export class ProposalRefused extends Error {}

/**
 * The first of `first` and its corrections that passes. Throws `ProposalRefused`, in words for the card, when none does or
 * when the check could not be made at all.
 */
export async function answerThatPasses<T extends { markdown: string }>(
  first: T,
  replaced: string,
  checks: ProposalChecks,
  correct: (previous: { markdown: string; problem: string }) => Promise<T>,
  onStep?: (what: Checking) => void,
): Promise<{ answer: T; passed: string[]; corrections: number }> {
  let answer = first;
  for (let corrections = 0; ; corrections += 1) {
    const result = await checkProposed(answer.markdown, replaced, checks, onStep);
    if (result.ok) return { answer, passed: result.passed, corrections };
    if (!result.retryable || corrections >= MAX_CORRECTIONS) {
      const failed = result.retryable ? "did not pass its check" : "could not be checked";
      throw new ProposalRefused(`The ${result.what} ${failed}, so nothing is proposed. ${result.why}`);
    }
    // The server limits how much of a reason it takes; the end of a compiler's output is the part that says what failed.
    answer = await correct({ markdown: answer.markdown, problem: result.why.slice(-PROBLEM_CHARS) });
  }
}

const PROBLEM_CHARS = 3_500;
