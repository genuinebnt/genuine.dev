import { answerShape, type Change, type EditedBlock, type Edits } from "./askChanges";
import { elementsOfParts } from "./askSvg";
import type { FlowTone, Renderer, SteppedSpec, SteppedStep } from "./renderWasm";

/**
 * Changes to a drawing told in steps that the site drew from a list of boxes and steps. The list is changed and every step is drawn again,
 * the wide layout and the one for a phone, so a change can neither miss one of them nor stand where there is no room.
 */

/** A step as the model writes it. */
export const STEP_SHAPE = '{"caption": "one plain sentence of at most 160 characters that says what happens", "arrows": [{"from": "node id", "to": "node id", "label": "optional, at most 32 characters", "dashed": false}], "boxes": ["node id"]}';
/** What a step has to keep to; goes on after "each step with". */
export const STEP_RULES = 'the one or two arrows that belong to it; the same two boxes can be joined again in a later step with other words. A reply is a dashed arrow. "boxes" is for a box that a step is about when no arrow of the step touches it, and is left out otherwise.';

type StepEdit =
  | { do: "add"; after: number; step: SteppedStep }
  | { do: "change"; step: number; caption?: string; arrows?: SteppedStep["arrows"]; boxes?: string[] }
  | { do: "drop"; step: number };
type BoxEdit = { do: "box"; id: string; label?: string; tone?: FlowTone } | { do: "unbox"; id: string };

export type SteppedEdit = StepEdit | BoxEdit;

const EDITS = `{"do":"change","step":2,"caption":"What happens in step 2","arrows":[...],"boxes":[...]}
{"do":"add","after":3,"caption":"What the missing step shows","arrows":[...],"boxes":["node id"]}
{"do":"drop","step":4}
{"do":"box","id":"worker","label":"Worker","tone":"acc"}
{"do":"unbox","id":"worker"}`;

const INSTRUCTION = `You help the author of an article with a drawing in it that a reader steps through: boxes, and at each step the arrows between them that belong to it. The text you are given is its boxes and its steps. The site draws them and puts everything where it fits; an arrow of an earlier step stays to be seen, faintly.
${answerShape(EDITS, "Show the wait between the two calls")}
A step is ${STEP_SHAPE}.
"change" replaces what it names in a step ("caption", "arrows" or "boxes") and leaves the rest of it. "add" puts a new step after another; 0 puts it first. "box" changes a box, or adds one with a new id; "unbox" takes one out with its arrows. Steps are named by their numbers in the text as it is given, whatever else you change. Each step has ${STEP_RULES} Labels have at most 32 characters. Tones are acc, fnc, vio, grn, warn, bad and dim.`;

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

function readArrows(value: unknown): SteppedStep["arrows"] | null {
  if (!Array.isArray(value)) return null;
  const arrows = (value as Record<string, unknown>[]).map((arrow) => (isText(arrow?.from) && isText(arrow.to) ? { from: arrow.from, to: arrow.to, label: isText(arrow.label) ? arrow.label.trim() : null, dashed: arrow.dashed === true } : null));
  return arrows.every((arrow) => arrow !== null) ? arrows : null;
}
const readBoxes = (value: unknown): string[] | null => (Array.isArray(value) && value.every(isText) ? value : null);

function readEdit(value: unknown): SteppedEdit | null {
  const edit = value as Record<string, unknown> | null;
  if (!edit || typeof edit !== "object") return null;
  if (edit.do === "drop") return typeof edit.step === "number" ? { do: "drop", step: edit.step } : null;
  if (edit.do === "unbox") return isText(edit.id) ? { do: "unbox", id: edit.id } : null;
  if (edit.do === "box") return isText(edit.id) ? { do: "box", id: edit.id, ...(isText(edit.label) && { label: edit.label.trim() }), ...(isText(edit.tone) && { tone: edit.tone as FlowTone }) } : null;
  const [arrows, boxes] = [edit.arrows === undefined ? undefined : readArrows(edit.arrows), edit.boxes === undefined ? undefined : readBoxes(edit.boxes)];
  if (arrows === null || boxes === null) return null;
  if (edit.do === "add") return typeof edit.after === "number" && isText(edit.caption) ? { do: "add", after: edit.after, step: { caption: edit.caption, arrows: arrows ?? [], boxes: boxes ?? [] } } : null;
  if (edit.do !== "change" || typeof edit.step !== "number") return null;
  return { do: "change", step: edit.step, ...(isText(edit.caption) && { caption: edit.caption }), ...(arrows && { arrows }), ...(boxes && { boxes }) };
}

/** The list with `edits` made, and what they wrote: steps by themselves, boxes by their ids. */
function edited(spec: SteppedSpec, edits: readonly SteppedEdit[]): { spec: SteppedSpec; steps: SteppedStep[]; boxes: Set<string> } | { error: string } {
  let nodes = spec.nodes.map((node) => ({ ...node }));
  /** Each step of the block as it was given, followed by the ones put after it; the first entry is what comes before all of them. */
  const places: { own: SteppedStep | null; after: SteppedStep[] }[] = [{ own: null, after: [] }, ...spec.steps.map((step) => ({ own: { ...step }, after: [] }))];
  const fresh = { steps: [] as SteppedStep[], boxes: new Set<string>() };
  const gone = new Set<string>();
  for (const edit of edits) {
    if (edit.do === "box") {
      const node = nodes.find(({ id }) => id === edit.id);
      if (!node && !edit.label) return { error: `there is no box \`${edit.id}\`; a new one needs a "label"` };
      if (node) Object.assign(node, { label: edit.label ?? node.label, tone: edit.tone ?? node.tone });
      else nodes.push({ id: edit.id, label: edit.label ?? edit.id, tone: edit.tone ?? "acc" });
      fresh.boxes.add(edit.id);
      continue;
    }
    if (edit.do === "unbox") {
      if (!nodes.some(({ id }) => id === edit.id)) return { error: `there is no box \`${edit.id}\`` };
      nodes = nodes.filter(({ id }) => id !== edit.id);
      gone.add(edit.id);
      continue;
    }
    const number = edit.do === "add" ? edit.after : edit.step;
    const place = places[number];
    if (!place || (number === 0 && edit.do !== "add")) return { error: `there is no step ${number}; the drawing has 1 to ${spec.steps.length}` };
    if (edit.do === "add") {
      place.after.push(edit.step);
      fresh.steps.push(edit.step);
    } else if (!place.own) return { error: `step ${number} was taken out` };
    else if (edit.do === "drop") place.own = null;
    else {
      const { caption = place.own.caption, arrows = place.own.arrows, boxes = place.own.boxes } = edit;
      const isRedrawn = edit.arrows !== undefined || edit.boxes !== undefined;
      place.own = { caption, arrows, boxes };
      if (isRedrawn) fresh.steps.push(place.own);
    }
  }
  const steps = places.flatMap(({ own, after }) => [...(own ? [own] : []), ...after]);
  for (const step of steps) {
    step.arrows = step.arrows.filter(({ from, to }) => !gone.has(from) && !gone.has(to));
    step.boxes = step.boxes.filter((id) => !gone.has(id));
  }
  return { spec: { nodes, steps }, ...fresh, steps: fresh.steps };
}

/** What stands in the model's text for each step: what is not there is not written. */
const stepInWords = ({ caption, arrows, boxes }: SteppedStep) =>
  JSON.stringify({ caption, arrows: arrows.map(({ from, to, label, dashed }) => ({ from, to, ...(label && { label }), ...(dashed && { dashed }) })), ...(boxes.length > 0 && { boxes }) });

/** How a drawing the site made from `spec` is changed. */
export function steppedEdits(renderer: Pick<Renderer, "compileStepped">, spec: SteppedSpec): Edits<SteppedEdit> {
  const apply = (changes: readonly Change<SteppedEdit>[]): { ok: EditedBlock } | { error: string } => {
    const made = edited(spec, changes.flatMap(({ edits }) => edits));
    if ("error" in made) return made;
    const drawn = renderer.compileStepped(made.spec);
    if ("error" in drawn) return { error: drawn.error.join("; ") };
    const { block } = drawn.ok;
    const ids = made.spec.steps.map((step) => [
      ...(made.steps.includes(step) ? [...step.arrows.map(({ from, to }) => `edge-${from}-${to}`), ...step.boxes.map((id) => `node-${id}`)] : []),
      ...[...made.boxes].map((id) => `node-${id}`),
    ]);
    return { ok: { block, fresh: elementsOfParts(block, ids) } };
  };
  const text = `Boxes:\n${spec.nodes.map((node) => JSON.stringify(node)).join("\n")}\n\nSteps:\n${spec.steps.map((step, at) => `${at + 1}. ${stepInWords(step)}`).join("\n")}`;
  return { instruction: INSTRUCTION, text, where: ({ name }) => `“${name}”`, read: readEdit, apply };
}
