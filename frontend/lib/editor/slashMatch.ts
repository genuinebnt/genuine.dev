import type { ResolvedPos } from "@tiptap/pm/model";

/** What the slash menu is typed into: where the `/…` text sits and what follows the slash. */
export type SlashMatch = { range: { from: number; to: number }; query: string; text: string };

/** `/ai` is the one command that takes a sentence, so it alone may contain spaces. */
const AI_COMMAND = /^ai(?:\s|$)/i;

/**
 * Finds the `/…` text the caret is in. A plain `/query` ends at the first space, so
 * "and/or then" never opens the menu; `/ai describe what to write` stays open to the end
 * of what was typed, because that sentence is the request.
 *
 * In a code block a slash is nearly always code (a comment, a path, a division), so only
 * `/ai` on a line of its own opens the menu there.
 */
export function matchSlashText(before: string, cursor: number, inCode = false): SlashMatch | null {
  const found = inCode ? codeAiCommand(before) : (lastAiCommand(before) ?? lastPlainSlash(before));
  if (found === null) return null;
  const text = before.slice(found);
  return { range: { from: cursor - text.length, to: cursor }, query: text.slice(1), text };
}

function lastAiCommand(before: string): number | null {
  for (let at = before.lastIndexOf("/"); at >= 0; at = before.lastIndexOf("/", at - 1)) {
    if (AI_COMMAND.test(before.slice(at + 1))) return at;
    if (at === 0) break;
  }
  return null;
}

function codeAiCommand(before: string): number | null {
  const lineStart = before.lastIndexOf("\n") + 1;
  const line = before.slice(lineStart);
  const indent = line.length - line.trimStart().length;
  return line[indent] === "/" && AI_COMMAND.test(line.slice(indent + 1)) ? lineStart + indent : null;
}

function lastPlainSlash(before: string): number | null {
  const at = before.lastIndexOf("/");
  if (at < 0 || /\s/.test(before.slice(at + 1))) return null;
  return at;
}

/** Adapts {@link matchSlashText} to the suggestion plugin's matcher signature. */
export function findSlashMatch({ $position }: { $position: ResolvedPos }): SlashMatch | null {
  const before = $position.parent.textBetween(0, $position.parentOffset, undefined, "\ufffc");
  return matchSlashText(before, $position.pos, Boolean($position.parent.type.spec.code));
}
