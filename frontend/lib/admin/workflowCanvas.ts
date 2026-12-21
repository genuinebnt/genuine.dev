import { innerSteps, kindWords, minutesWords, offeredBy, predicateWords, type CheckView, type Offered, type Place, type StepKind, type WorkflowStep } from "./workflows";

/** One box on the canvas. `empty` stands for an arm of a branch with no steps, so the way it takes is still drawn. */
export interface CanvasNode {
  id: string;
  kind: StepKind | "empty";
  /** The box's place on the grid: columns run in the order steps run, rows separate the ways a branch takes. */
  col: number;
  row: number;
}

export interface CanvasEdge {
  from: string;
  to: string;
  /** Why this way is taken: "yes", "no", "each", "again". */
  label?: string;
}

export interface Canvas {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  columns: number;
  rows: number;
}

interface Tail {
  id: string;
  label?: string;
}

interface Laid {
  endCol: number;
  rows: number;
  tails: Tail[];
}

/** Lays `steps` out from `col`, `row`, joining each to what came before; returns where the next step would go and what it joins to. */
function lay(steps: WorkflowStep[], col: number, row: number, entry: Tail[], canvas: Canvas): Laid {
  let at = col;
  let tails = entry;
  let rows = steps.length ? 1 : 0;

  for (const step of steps) {
    canvas.nodes.push({ id: step.id, kind: step.kind, col: at, row });
    for (const tail of tails) canvas.edges.push({ from: tail.id, to: step.id, label: tail.label });

    if (step.kind === "branch") {
      const yes = layArm(step.then, `${step.id}:yes`, "yes", step.id, at + 1, row, canvas);
      const no = layArm(step.otherwise, `${step.id}:no`, "no", step.id, at + 1, row + yes.rows, canvas);
      at = Math.max(yes.endCol, no.endCol);
      tails = [...yes.tails, ...no.tails];
      rows = Math.max(rows, yes.rows + no.rows);
    } else if (step.kind === "map" || step.kind === "retry") {
      const body = lay([step.body], at + 1, row, [{ id: step.id, label: step.kind === "map" ? "each" : "again" }], canvas);
      at = body.endCol;
      tails = body.tails;
      rows = Math.max(rows, body.rows);
    } else {
      at += 1;
      tails = [{ id: step.id }];
    }
  }
  return { endCol: at, rows, tails };
}

/** One way out of a branch: its steps, or a stand-in box when it has none. */
function layArm(steps: WorkflowStep[], emptyId: string, label: string, from: string, col: number, row: number, canvas: Canvas): Laid {
  if (steps.length === 0) {
    canvas.nodes.push({ id: emptyId, kind: "empty", col, row });
    canvas.edges.push({ from, to: emptyId, label });
    return { endCol: col + 1, rows: 1, tails: [{ id: emptyId }] };
  }
  return lay(steps, col, row, [{ id: from, label }], canvas);
}

/** Where every step goes, and the lines between them. Steps run left to right; a branch's two ways stack and join again after it. */
export function layout(steps: WorkflowStep[]): Canvas {
  const canvas: Canvas = { nodes: [], edges: [], columns: 0, rows: 0 };
  const laid = lay(steps, 0, 0, [], canvas);
  canvas.columns = laid.endCol;
  canvas.rows = laid.rows;
  return canvas;
}

/** The title and the line under it that a box shows for a step. */
export function nodeWords(step: WorkflowStep): { title: string; detail: string } {
  const title = kindWords(step.kind);
  switch (step.kind) {
    case "agent":
      return { title, detail: step.prompt.trim().slice(0, 48) || "No question yet" };
    case "notify":
      return { title, detail: step.title.trim() || "No title yet" };
    case "check":
      return { title, detail: step.check || "No check yet" };
    case "wait":
      return { title, detail: minutesWords(step.minutes) };
    case "branch":
      return { title, detail: predicateWords(step.when) };
    case "map":
      return { title, detail: `${step.over || "no list yet"} · up to ${step.max}` };
    case "retry":
      return { title, detail: `up to ${step.attempts} tries` };
    case "prepare":
      return { title, detail: `${step.dialog} dialog` };
  }
}

/** Where a step stands: its place, what the steps before it offer, and the list it belongs to (none for the one step inside a map or retry). */
export interface Located {
  step: WorkflowStep;
  place: Place;
  offered: Offered;
  siblings: WorkflowStep[] | null;
  index: number;
}

/** Finds a step by id, working out what the editor needs to show its fields: the same context the list editor gives it. */
export function locate(steps: WorkflowStep[], id: string, checks: CheckView[], place: Place = "top", earlier: Offered = { facts: [], lists: [] }): Located | null {
  for (const [index, step] of steps.entries()) {
    const offered = offeredBy(steps, index, checks, earlier);
    if (step.id === id) return { step, place, offered, siblings: steps, index };
    if (step.kind === "branch") {
      const inArm = locate(step.then, id, checks, "arm", offered) ?? locate(step.otherwise, id, checks, "arm", offered);
      if (inArm) return inArm;
    } else if (step.kind === "map" || step.kind === "retry") {
      const inBody = locate([step.body], id, checks, step.kind, offered);
      if (inBody) return { ...inBody, siblings: null };
    }
  }
  return null;
}

/** The steps with the one called `id` swapped for `next`, wherever it stands. */
export function replaceStep(steps: WorkflowStep[], id: string, next: WorkflowStep): WorkflowStep[] {
  return steps.map((step) => {
    if (step.id === id) return next;
    if (step.kind === "branch") return { ...step, then: replaceStep(step.then, id, next), otherwise: replaceStep(step.otherwise, id, next) };
    if (step.kind === "map" || step.kind === "retry") return { ...step, body: replaceStep([step.body], id, next)[0] };
    return step;
  });
}

/** Rebuilds the list that holds `id` with `change` applied to it; a step inside a map or retry has no list, so it is left alone. */
export function changeList(steps: WorkflowStep[], id: string, change: (list: WorkflowStep[]) => WorkflowStep[]): WorkflowStep[] {
  if (steps.some((step) => step.id === id)) return change(steps);
  return steps.map((step) => (step.kind === "branch" ? { ...step, then: changeList(step.then, id, change), otherwise: changeList(step.otherwise, id, change) } : step));
}

/** The ids of steps inside `step`, itself included. */
export const idsWithin = (step: WorkflowStep): string[] => [step.id, ...innerSteps(step).flatMap(idsWithin)];
