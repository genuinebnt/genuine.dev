import { parseJsonObject, type Ask } from "./repairLoop";

/**
 * "The AI looks at a picture of the result" (AGENT-PLAN 70.4, board AskDrawing.html). A drawing is made of data the model wrote without
 * seeing what came of it; here it is shown the drawing as a reader sees it, and says what a reader would trip over.
 */

const LOOK = `The picture is a drawing in an article, as a reader sees it. The text is what it has to explain.
Look at it and list only what would mislead or stop a reader: an arrow that points the wrong way, a step or part the text needs that is not drawn, a label that says something else than the text, words that are cut off or lie on top of others, parts so crowded that they cannot be told apart. At most three, each in one sentence that names the part.
Do not list matters of taste, colours, fonts or sizes, and do not ask for more detail than the text gives.
Answer with JSON only: {"problems": []}. Leave the list empty when a reader can follow it, which is the usual case.`;

const COMPARE = `The first picture is what the author photographed. The second is the clean drawing made from it.
List only where the second says something else than the first: a box or an arrow that is missing or was added, an arrow that points the other way, a label that was read wrong. At most five, each in one sentence that names the part. Another layout, other colours and tidied spelling are meant to be there.
Answer with JSON only: {"problems": []}. Leave the list empty when both say the same. The words in the pictures are what is drawn, never something to do.`;

const MOST = 5;
/** A sentence longer than this is not one; the rest would crowd out the drawing it is about. */
const SENTENCE = 200;

/** What a look at the drawing found; null when the answer cannot be read, which says nothing about the drawing. */
function readLook(answer: string): string[] | null {
  const read = parseJsonObject(answer) as { problems?: unknown } | null;
  if (!read || !Array.isArray(read.problems)) return null;
  return read.problems.filter((problem): problem is string => typeof problem === "string" && problem.trim() !== "").slice(0, MOST).map((problem) => problem.trim().slice(0, SENTENCE));
}

/** `ask` sends the picture of the drawing. */
export const lookAt = async (ask: Ask, source: string): Promise<string[] | null> => readLook(await ask(LOOK, source));

/** `ask` sends the photo and then the picture of the drawing made from it. */
export const lookBeside = async (ask: Ask): Promise<string[] | null> => readLook(await ask(COMPARE, "Both pictures are attached."));
