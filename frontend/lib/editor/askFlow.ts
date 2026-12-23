import { askUntilRight, CHANGES_NOTHING, INSTRUCTION_ROOM, parseJsonObject, type Ask } from "./repairLoop";
import { CLEARER_SUGGESTION, type Suggestion } from "./askKinds";
import { fixable } from "./diagramSpec";
import type { FlowEdit, FlowEdited, FlowSpec, FlowTone, Renderer } from "./renderWasm";

/**
 * Asking about a `:::flow` (AGENT-PLAN 70.1, board AskDrawing.html). The model answers in words, or with a short list of edits to the
 * recipe; the renderer says which of them can be made and draws the result. Nothing here touches the post.
 */

type FlowRenderer = Pick<Renderer, "editFlow">;

/** A box or an arrow of a drawing, by the id its part is drawn with. */
export type FlowPart = { id: string; name: string; tone: FlowTone } & ({ kind: "box"; box: string } | { kind: "arrow"; from: string; to: string; index: number });

/** Every part that can be asked about; `edges` are the arrows' ids in the recipe's order. */
export function flowParts(spec: FlowSpec, edges: string[]): FlowPart[] {
  const label = labels(spec);
  return [
    ...spec.nodes.map((node): FlowPart => ({ kind: "box", id: `node-${node.id}`, box: node.id, name: node.label, tone: node.tone })),
    ...spec.edges.map((edge, index): FlowPart => ({ kind: "arrow", id: edges[index], index, from: edge.from, to: edge.to, name: edge.label ?? `${label(edge.from)} → ${label(edge.to)}`, tone: "dim" })),
  ];
}

const labels = (spec: FlowSpec) => (id: string) => spec.nodes.find((node) => node.id === id)?.label ?? id;

const QUEUE = /queue|buffer|channel|topic|inbox|backlog|stream/i;
const STORE = /\b(db|database|postgres\w*|mysql|sqlite|redis|cache|store|storage|disk|bucket|s3)\b/i;
const WORKER = /worker|consumer|processor|runner|handler|job\b/i;
const COPY = /copy|replica|mirror|follower|standby/i;
const FAILURE = /fail|retr|error|dead|timeout|crash|giv|reject|429|5\d\d/i;
const LIMIT = /\d|max|limit|bounded|unbounded/i;

/**
 * What is worth asking about a drawing, read from the drawing itself: no model call. With `picked` only that part is looked at, and the
 * questions say "it"; without, the ones across the drawing name their box.
 */
export function flowSuggestions(spec: FlowSpec, parts: FlowPart[], picked: string | null): Suggestion[] {
  const found = parts.flatMap((part) => (picked !== null && part.id !== picked ? [] : part.kind === "box" ? aboutBox(spec, part, picked !== null) : aboutArrow(part, picked !== null)));
  if (picked !== null) return found.slice(0, 3);
  const tellable = spec.steps.length === 0 && spec.edges.length >= 2;
  return [CLEARER_SUGGESTION, ...found.slice(0, 2), ...(tellable ? [{ ask: "Play it step by step", why: "Steps that follow your text, with a Play button for readers", part: null }] : [])];
}

function aboutBox(spec: FlowSpec, part: Extract<FlowPart, { kind: "box" }>, picked: boolean): Suggestion[] {
  const { box, name, id } = part;
  const out = spec.edges.filter((edge) => edge.from === box);
  const into = spec.edges.filter((edge) => edge.to === box);
  const label = labels(spec);
  const it = picked ? "it" : `“${name}”`;
  const found: Suggestion[] = [];
  const add = (ask: string, why: string | null) => found.push({ ask, why, part: id });

  if (out.length + into.length === 0) add(`How does ${it} connect to the rest?`, "No arrow touches it");
  const fromQueue = into.some((edge) => QUEUE.test(label(edge.from)));
  const fails = out.some((edge) => edge.dashed || FAILURE.test(edge.label ?? "") || FAILURE.test(label(edge.to)));
  if (!QUEUE.test(name) && (WORKER.test(name) || fromQueue) && !fails) add(`What if ${it} crashes?`, "Nothing in the drawing says");
  if (QUEUE.test(name) && !FAILURE.test(name) && ![name, ...[...out, ...into].map((edge) => edge.label ?? "")].some((words) => LIMIT.test(words))) {
    add(`What if ${it} fills up?`, "It has no limit in the drawing");
  }
  if (STORE.test(name) && !COPY.test(name) && !out.some((edge) => COPY.test(label(edge.to)))) add(picked ? "Add a copy to read from" : `Add a copy of ${it} to read from`, null);
  if (picked) add("What does it do here?", "Answers in words, changes nothing");
  return found;
}

function aboutArrow(part: Extract<FlowPart, { kind: "arrow" }>, picked: boolean): Suggestion[] {
  if (!picked) return [];
  const unnamed = part.name.includes(" → ");
  return [
    ...(unnamed ? [{ ask: "Say what this arrow carries", why: "It has no words", part: part.id }] : []),
    { ask: "What if this step fails?", why: null, part: part.id },
    { ask: "Why is this step needed?", why: "Answers in words, changes nothing", part: part.id },
  ];
}

/** One line of a proposal, in the words beside its tick. `before` is the drawing it changes and `after` the one with everything made. */
export function describeEdit(edit: FlowEdit, before: FlowSpec, after: FlowSpec): string {
  const old = labels(before);
  const name = (id: string) => (after.nodes.some((node) => node.id === id) ? labels(after)(id) : old(id));
  switch (edit.do) {
    case "add":
      return `Add a box, “${edit.label}”`;
    case "rename":
      return `Rename “${old(edit.id)}” to “${edit.label}”`;
    case "colour":
      return `Give “${name(edit.id)}” another colour`;
    case "remove": {
      const arrows = before.edges.filter((edge) => edge.from === edit.id || edge.to === edit.id).length;
      return `Take out “${old(edit.id)}”${arrows === 0 ? "" : arrows === 1 ? " and its arrow" : ` and its ${arrows} arrows`}`;
    }
    case "connect":
      return `Add ${edit.dashed ? "a dashed arrow" : "an arrow"} from ${name(edit.from)} to ${name(edit.to)}${edit.label ? `, “${edit.label}”` : ""}`;
    case "disconnect":
      return `Take out the arrow from ${name(edit.from)} to ${name(edit.to)}`;
    case "relabel":
      return edit.label.trim() ? `Write “${edit.label}” on the arrow from ${name(edit.from)} to ${name(edit.to)}` : `Take the words off the arrow from ${name(edit.from)} to ${name(edit.to)}`;
    case "box": {
      const inside = edit.around.map((id) => `“${name(id)}”`);
      const listed = inside.length > 1 ? `${inside.slice(0, -1).join(", ")} and ${inside.at(-1)}` : inside.join("");
      return `Draw a box round ${listed}, “${edit.name}”`;
    }
    case "unbox":
      return `Take away the box “${edit.name}”`;
    case "about":
      return "Describe the change for a reader who cannot see it";
    case "direction":
      return edit.direction === "down" ? "Lay it out from top to bottom" : "Lay it out from left to right";
    case "steps":
      return edit.steps.length === 0 ? "Take its steps away" : edit.steps.length === 1 ? "Tell it in one step" : `Tell it in ${edit.steps.length} steps, with a Play button`;
    case "follow":
      return edit.on ? "Keep it in view while its steps are read as text" : "Let readers play it with a Play button";
  }
}

/** What an answer comes to: words, changes, or both. */
export type FlowProposal = {
  question: string;
  /** The block the changes were written for. */
  base: string;
  answer: string;
  changes: { edit: FlowEdit; words: string }[];
  /** What the drawing says to a reader who cannot see it once every change is made. */
  about: FlowEdit | null;
};

/** A proposal with some of its ticks on, drawn. `held` are the ticked changes that need one that is not. */
export type FlowPreview = { edited: FlowEdited; held: Set<number>; made: number; fresh: string[] };

/** The drawing with the changes in `ticked`, or `null` when what is left of it cannot be drawn. */
export function previewProposal(renderer: FlowRenderer, proposal: FlowProposal, ticked: ReadonlySet<number>): FlowPreview | null {
  const chosen = proposal.changes.map((_, index) => index).filter((index) => ticked.has(index));
  const all = chosen.length === proposal.changes.length;
  // The new description speaks of every change, so it only fits when they are all kept.
  const edits = [...chosen.map((index) => proposal.changes[index].edit), ...(all && proposal.about ? [proposal.about] : [])];
  const result = renderer.editFlow(proposal.base, edits);
  if ("error" in result) return null;
  const outcomes = result.ok.outcomes.slice(0, chosen.length);
  const held = new Set(chosen.filter((_, at) => "refused" in outcomes[at]));
  return {
    edited: result.ok,
    held,
    made: chosen.length - held.size,
    fresh: outcomes.flatMap((outcome) => ("done" in outcome ? outcome.done : [])),
  };
}

const INSTRUCTION = `You help the author of an article with one drawing of boxes and arrows. The text you are given is the drawing's recipe: a line \`id tone: Label\` is a box, \`from -> to: label\` an arrow, \`from --> to\` a dashed one, and \`@box Name: id, id\` a box round others that live together.
Answer with JSON only: {"answer": "", "changes": []}.
When the author asks to explain something, write "answer" in one to three plain sentences and leave "changes" empty. When they ask for a change, or ask what is missing ("what if it crashes?"), list the smallest changes that show it, and leave "answer" empty unless a sentence is needed.
A change is one of:
{"do":"add","id":"dead-letters","label":"Dead letters","tone":"bad"}
{"do":"rename","id":"queue","label":"Queue, max 100"}
{"do":"colour","id":"queue","tone":"warn"}
{"do":"remove","id":"queue"}
{"do":"connect","from":"worker","to":"dead-letters","label":"gives up","dashed":true}
{"do":"disconnect","from":"api","to":"queue"}
{"do":"relabel","from":"api","to":"queue","label":"push"}
{"do":"box","name":"Worker machine","around":["worker-1","worker-2"]}
{"do":"unbox","name":"Worker machine"}
{"do":"direction","direction":"down"}
{"do":"steps","steps":[{"parts":["api","api -> queue"],"text":"The API pushes a job and answers at once."}]}
{"do":"follow","on":true}
{"do":"about","text":"One or two sentences that describe the drawing after the changes, for a reader who cannot see it"}
Rules: at most five changes, and one "about" with them. Use the ids in the recipe; a new id is lower case with hyphens. Labels have at most 32 characters. Tones are acc, fnc, vio, grn, warn, bad and dim; "bad" is for failure. Dashed arrows are for what happens only sometimes. Use names and numbers from the text around the drawing where it has them, and never state a number it does not give. Do not change what was not asked about.
Steps let a reader play the drawing, so only send them when asked to tell or play it, or when its order is what has to be made clearer: three to eight, in the order and the words of the text around the drawing. Each names the boxes and arrows it lights and says one sentence of at most 160 characters. They replace the ones there are. "follow" makes the steps paragraphs of the article, up to 400 characters each, and the drawing stays in view and lights the one being read: only when asked for.`;

/** What the author pointed at, for the model. */
function pointedAt(part: FlowPart | null): string {
  if (!part) return "";
  return part.kind === "box" ? `They tapped the box \`${part.box}\` (“${part.name}”); “it” means that box.\n` : `They tapped the arrow from \`${part.from}\` to \`${part.to}\`; “it” means that arrow.\n`;
}

/** A number with nothing but a sign and a unit to it, unlike “2PC” or “503 page”, which name something. */
const isMeasure = (label: string): boolean => /^[<>≤≥~≈=\s]*\d[\d.,\s]*(?:%|x|×|[nµum]?s|sec(?:onds?)?|min(?:utes?)?|h(?:ours?)?|days?|[kmgt]?i?b|bytes?|[rq]ps|[a-z]+\/s)?$/i.test(label.trim());

const EDIT_LIMIT = 8;
/** The longest question the box takes. */
export const QUESTION_LIMIT = 400;

function readChanges(value: unknown): FlowEdit[] | null {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) && value.every((item) => item && typeof item === "object" && typeof (item as { do?: unknown }).do === "string") ? (value as FlowEdit[]) : null;
}

export type FlowAnswer = { ok: true; proposal: FlowProposal } | { ok: false; problems: string[] };

/**
 * Asks `question` about the drawing in `block`. An edit that cannot be made, or that spoils the drawing, goes back to the model; what was
 * already wrong with the drawing does not. After the last round the edits that can be made are kept and the others left out.
 */
export async function askFlow(ask: Ask, renderer: FlowRenderer, block: string, question: string, part: FlowPart | null, abandoned: () => boolean = () => false): Promise<FlowAnswer> {
  const now = renderer.editFlow(block);
  if ("error" in now) return { ok: false, problems: now.error };
  const before = now.ok.spec;
  const known = new Set(drawingProblems(now.ok));
  const asItIs = JSON.stringify(before);
  /** Words an arrow already has, or a colour a box already has: a tick beside it would promise something that is not there. */
  const leavesAsItIs = (edit: FlowEdit): boolean => {
    const made = renderer.editFlow(block, [edit]);
    return "ok" in made && "done" in made.ok.outcomes[0] && JSON.stringify(made.ok.spec) === asItIs;
  };
  const first = `${INSTRUCTION}\n\n${pointedAt(part)}The author asks: ${question}`;

  const result = await askUntilRight<FlowProposal>(
    ask,
    first,
    (answer, problems) => {
      const wrong = `These problems were found with it:\n${problems.map((problem) => `- ${problem}`).join("\n").slice(0, 600)}\nAnswer with the corrected JSON only.`;
      const room = INSTRUCTION_ROOM - first.length - wrong.length;
      return `${first}\nYour last answer was:\n${answer.slice(0, Math.max(0, room))}\n${wrong}`;
    },
    block,
    (reply) => {
      const read = parseJsonObject(reply) as { answer?: unknown; changes?: unknown } | null;
      const edits = readChanges(read?.changes);
      if (!read || !edits) return { value: null, problems: ['the answer was not a JSON object with "answer" and "changes"'] };
      const answer = typeof read.answer === "string" ? read.answer.trim() : "";
      const told = edits.filter((edit) => edit.do !== "about");
      const wanted = told.filter((edit) => !leavesAsItIs(edit));
      const about = edits.find((edit) => edit.do === "about") ?? null;
      const propose = (changes: FlowProposal["changes"]): FlowProposal => ({ question, base: block, answer, changes, about: changes.length > 0 ? about : null });
      if (told.length > 0 && wanted.length === 0) return { value: null, problems: [CHANGES_NOTHING] };
      if (wanted.length === 0) return answer ? { value: propose([]), problems: [] } : { value: null, problems: ["the answer had neither words nor changes"] };
      const made = renderer.editFlow(block, about ? [...wanted, about] : wanted);
      if ("error" in made) return { value: null, problems: made.error };
      const { edges } = made.ok.spec;
      const loose = wanted.flatMap((edit) => (edit.do === "add" && edges.length > 0 && !edges.some(({ from, to }) => from === edit.id || to === edit.id) ? [`no arrow touches the new box \`${edit.id}\`: connect it to what it belongs with, or leave it out`] : []));
      const measures = wanted.flatMap((edit) => (edit.do === "add" && isMeasure(edit.label) ? [`the box \`${edit.id}\` holds only a measure, “${edit.label}”, which is not a part: write it in the label of the box or on the arrow it is about`] : []));
      const refused = made.ok.outcomes.flatMap((outcome) => ("refused" in outcome ? [outcome.refused] : []));
      const possible = wanted.filter((_, index) => "done" in made.ok.outcomes[index]);
      const changes = possible.map((edit) => ({ edit, words: describeEdit(edit, before, made.ok.spec) }));
      const tooMany = wanted.length > EDIT_LIMIT ? [`${wanted.length} changes is too many; at most five`] : [];
      return {
        value: changes.length > 0 || answer ? propose(changes) : null,
        problems: [...refused, ...loose, ...measures, ...tooMany, ...drawingProblems(made.ok).filter((problem) => !known.has(problem))],
      };
    },
    abandoned,
  );
  return result.ok ? { ok: true, proposal: result.value } : result;
}

/** What a reader would see wrong in either layout. */
function drawingProblems({ drawn }: FlowEdited): string[] {
  return [...new Set([...fixable(drawn.wide.problems), ...(drawn.narrow ? fixable(drawn.narrow.problems) : [])])];
}
