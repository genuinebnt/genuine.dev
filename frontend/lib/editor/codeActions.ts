/**
 * The selection tooltip's actions on code (AGENT-PLAN §64.1 S4): what each asks the model for, and the checks an answer passes
 * before it is shown. An answer that claims something about existing code must quote it from the selection (W13), and a
 * "comments only" edit must leave the code itself alone. No React and no editor here, so the checks are testable.
 */

/** Tools from the registry whose answer is prose about the selected code, and so must quote it verbatim. */
export const PROSE_ABOUT_CODE = new Set(["explain-code", "command-explainer", "regex-explainer", "complexity-note"]);

export type CodeEdit = { id: string; label: string; instruction: string };

const CODE_ONLY = "Answer with the code only, no fence and no explanation.";

/** Edits that change the selected code in place and show as a diff to accept. */
export const CODE_EDITS: CodeEdit[] = [
  {
    id: "add-comments",
    label: "Add comments",
    instruction: `Add short comments to this code that say why it does what it does, not what each line does. Change no code, names or formatting. Keep the language's comment style. ${CODE_ONLY}`,
  },
  {
    id: "tighten-code",
    label: "Tighten",
    instruction: `Tighten this code: remove redundancy and noise, keep its behaviour, its public names and its comments' meaning exactly. ${CODE_ONLY}`,
  },
];

/** Languages the Convert menu offers. */
export const CONVERT_LANGUAGES = ["Rust", "TypeScript", "JavaScript", "Python", "Go", "C", "Java", "Bash"] as const;

export function convertInstruction(language: string): CodeEdit["instruction"] {
  return `Convert this code to ${language}, with the same behaviour, in ${language}'s usual idiom and style. ${CODE_ONLY}`;
}

/** What "Fix this error" asks, with the error text the runner reported (or the author pasted). */
export function fixErrorInstruction(error: string): string {
  return `This code fails with the error below. Fix the code so it does not, changing as little as possible. ${CODE_ONLY}\n\nError:\n${error.trim().slice(0, 1500)}`;
}

/** The code in an answer: the first fenced block when the model fenced it anyway, otherwise the answer as it is. */
export function codeFromAnswer(answer: string): string {
  const fenced = /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(answer) ?? /```[^\n]*\n([\s\S]*?)\n?```/.exec(answer);
  return (fenced ? fenced[1] : answer).replace(/\s+$/, "");
}

const LINE_COMMENT: Record<string, string> = { python: "#", bash: "#", shell: "#", yaml: "#", toml: "#", sql: "--", lua: "--" };

/** A line with nothing on it but a comment, in this language's comment style. */
function isCommentLine(line: string, language: string | null): boolean {
  const trimmed = line.trim();
  const marker = LINE_COMMENT[(language ?? "").toLowerCase()];
  return marker ? trimmed.startsWith(marker) : trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*") || trimmed.startsWith("#");
}

/** Code lines without comment-only lines and blank ones, trimmed: what must be identical before and after "Add comments". */
function codeLines(text: string, language: string | null): string[] {
  return text.split("\n").filter((line) => line.trim() && !isCommentLine(line, language)).map((line) => line.trim());
}

/**
 * A sentence for the card when an "Add comments" answer changed more than comments, else `null`. Trailing comments on a
 * code line count as changing it, so the author is told rather than trusted.
 */
export function commentsOnlyWarning(original: string, answer: string, language: string | null): string | null {
  const before = codeLines(original, language);
  const after = codeLines(answer, language);
  const same = before.length === after.length && before.every((line, index) => line === after[index]);
  return same ? null : "This changes more than comments: check the code lines it touched.";
}

const normalise = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * The code quoted in an explanation (inline code spans and fenced lines) that is not in `source`. The verbatim-snippet rule:
 * anything claimed about existing code is copied from the selection, so a quote that is not there is flagged, not trusted.
 * Spans shorter than four characters are names and operators too common to check.
 */
export function unquotedClaims(answer: string, source: string): string[] {
  const haystack = normalise(source);
  const quotes = [...answer.matchAll(/`([^`\n]{4,})`/g)].map((match) => match[1]);
  const fenced = [...answer.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].flatMap((match) => match[1].split("\n"));
  const missing = [...quotes, ...fenced].map(normalise).filter((quote) => quote.length >= 4 && !haystack.includes(quote));
  return [...new Set(missing)];
}
