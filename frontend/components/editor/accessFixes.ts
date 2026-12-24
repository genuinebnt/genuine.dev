import { extractSvg, withCleanedSvg } from "../../lib/editor/svgClean";
import { blockAtLine } from "../../lib/editor/blockLines";
import { blockBody, captionedOpening, figureWords, withReducedMotion } from "../../lib/editor/figureText";
import type { EditorSession } from "./useEditorSession";
import { failureWords } from "../../lib/failureWords";
import { plural } from "../../lib/plural";

/** The block an audit finding names by line, as Markdown, with where it sits; `null` when the draft has changed since. */
function blockAt(session: EditorSession, line: number): { range: { from: number; to: number }; markdown: string } | null {
  const { editor, renderer } = session;
  if (!editor) return null;
  const serialize = (block: Parameters<typeof editor.schema.topNodeType.create>[1]) => renderer.serialize(editor.schema.topNodeType.create(null, block));
  const range = blockAtLine(editor.state.doc, session.markdown(), line, (node) => serialize(node));
  return range ? { range, markdown: serialize(editor.state.doc.slice(range.from, range.to).content) } : null;
}

function replaceBlock(session: EditorSession, range: { from: number; to: number }, markdown: string) {
  session.editor?.chain().focus().insertContentAt(range, session.renderer.parse(markdown).content ?? []).run();
}

/**
 * "It uses a colour literal": the drawing goes through the cleaner, which puts colours close to a theme token on that token and
 * reports the rest. No model; one edit, so ⌘Z undoes it. False when the block cannot be found, so the caller shows the line.
 */
export function putColoursOnTokens(session: EditorSession, line: number): boolean {
  const block = blockAt(session, line);
  const found = block && extractSvg(block.markdown);
  if (!block || !found) return false;
  try {
    const cleaned = session.renderer.cleanSvg(found.svg);
    const mapped = cleaned.colours.reduce((total, change) => total + change.count, 0);
    replaceBlock(session, block.range, withCleanedSvg(block.markdown, found, cleaned.svg));
    session.notify({
      icon: "✓",
      tone: mapped > 0 ? "var(--grn)" : "var(--dim)",
      text: mapped > 0 ? `Put ${plural(mapped, "colour")} on theme tokens` : "No colour was close to a theme token",
      detail: cleaned.kept_colours.length > 0 ? `${cleaned.kept_colours.slice(0, 3).join(", ")} stay as drawn · ⌘Z undoes it` : "⌘Z undoes it",
    });
  } catch (error) {
    session.notify({ icon: "!", tone: "var(--warn)", text: "That drawing could not be read", detail: failureWords(error, undefined) });
    return false;
  }
  return true;
}

/**
 * "It moves with no reduced-motion path": the drawing gets a CSS rule that holds it still for readers who ask for less motion.
 * One edit, so ⌘Z undoes it. False when the block cannot be found or nothing CSS can do would stop it, so the caller shows the line.
 */
export function addReducedMotion(session: EditorSession, line: number): boolean {
  const block = blockAt(session, line);
  const next = block && withReducedMotion(block.markdown, String(line));
  if (!block || !next) {
    session.notify({ icon: "?", tone: "var(--warn)", text: "That motion needs a change by hand", detail: "only CSS animation can be held still by a rule" });
    return false;
  }
  replaceBlock(session, block.range, next);
  session.notify({ icon: "✓", tone: "var(--grn)", text: "Added a still version", detail: "for readers who ask for less motion · ⌘Z undoes it" });
  return true;
}

/**
 * "It can flash" and "It plays on its own": the drawing's times are slowed or its repeats counted, so it stays under three flashes a
 * second and rests within five seconds. One edit, so ⌘Z undoes it. False when that does not settle it, so the caller shows the line.
 */
export function calmMotion(session: EditorSession, line: number): boolean {
  const block = blockAt(session, line);
  const next = block && session.renderer.calmMotion(block.markdown);
  if (!block || !next) {
    session.notify({ icon: "?", tone: "var(--warn)", text: "That motion needs a change by hand", detail: "its parts run at speeds that cannot all be calmed at once" });
    return false;
  }
  replaceBlock(session, block.range, next);
  session.notify({ icon: "✓", tone: "var(--grn)", text: "Calmed the motion", detail: "no fast flashes, and it rests within 5 seconds · ⌘Z undoes it" });
  return true;
}

/**
 * "A figure has no text alternative": the assistant writes one short caption from the words in the drawing, or from the lines the block is written in,
 * and it goes on the block's opening line as the quoted caption the renderer numbers as a figure. False when the block is not found.
 */
export async function captionFigure(session: EditorSession, line: number): Promise<boolean> {
  const block = blockAt(session, line);
  if (!block) return false;
  const found = extractSvg(block.markdown);
  const material = found ? figureWords(found.svg) : blockBody(block.markdown);
  if (!found && !material) return false;
  const answer = await session.ask(
    "Write a caption of at most 14 words saying what this figure shows, for a reader who cannot see it. Use only the words in the figure. Answer with the caption only.",
    material || "a diagram",
  );
  const next = captionedOpening(block.markdown, answer);
  if (!next) {
    session.notify({ icon: "?", tone: "var(--warn)", text: "The AI did not write a caption", detail: "nothing was changed" });
    return true;
  }
  replaceBlock(session, block.range, next);
  session.notify({ icon: "✓", tone: "var(--grn)", text: "Added a caption", detail: "⌘Z undoes it" });
  return true;
}
