/**
 * The state of the "Start a post" flow (docs/AGENT-PLAN.md §68.1) as one reducer, so every way of moving (a button, Back,
 * Skip, a reload) agrees on the rules. The five steps are the ones on the progress strip; a skipped step shows as a dash and
 * is never a failure. The state is plain JSON, kept per draft in this browser, so a reload keeps the place.
 */
import type { ResearchNotes, SourceReference } from "../../admin/client";
import { isPostKind, type PostKindId } from "./recipes";

export const STEPS = ["kind", "promise", "material", "outline", "draft"] as const;
export type Step = (typeof STEPS)[number];

export type Way = "material" | "interview";

/** Something the owner gave: a paste, the answer to an interview question (then `question` is set), or a source file (then `path` is). `name` is what a saved log or note was called: it is the owner's own words, so it goes without a path. */
export type Piece = { id: string; question?: string; path?: string; name?: string; text: string };

/** A fact about a source file also says which file, and `end` is the last line of its quote. */
export type Fact = { id: string; class: string; text: string; source: string; quote: string; line: number; path?: string; end?: number };

/** One interview turn. `later` marks a question to come back to; a skipped or later turn has no answer. */
export type Turn = { question: string; answer: string | null; later: boolean };

export type SectionPlan = { title: string; factIds: string[]; /** What the section is for, kept on its heading once it is accepted. A plan stored before there were any has none. */ purpose?: string };
export type Shape = { name: string; sections: SectionPlan[]; leavesOut: string };

/** A drafted section waiting for Accept, with what the checks found. */
export type Proposal = { markdown: string; sources: string[]; todos: string[]; refused: { text: string; why: string }[] };

/** What "Read this source" kept: the notes, private to this draft and never published. */
export type SourceNote = { id: string; label: string; notes: ResearchNotes; reference: SourceReference | null; removed: number; /** The notes are of the start of a longer page. */ cut?: boolean };

export type SectionState = "todo" | "proposed" | "accepted" | "skipped";

export type FlowState = {
  v: 1;
  /** False after Esc: the flow is left but everything given is kept. */
  active: boolean;
  step: Step;
  skipped: Step[];
  kind: PostKindId | null;
  promise: string;
  way: Way | null;
  pieces: Piece[];
  turns: Turn[];
  facts: Fact[];
  /** Facts the owner struck, by `source:quote`, so a new facts run keeps them struck. */
  struck: string[];
  /** Research notes from sources the owner had read. */
  sources: SourceNote[];
  gaps: string[];
  shapes: Shape[];
  /** The sections picked from several shapes, in the order picked, while the owner is mixing; `null` while picking a whole shape. */
  mix: SectionPlan[] | null;
  /** The shape in use: a pick from `shapes`, or a mix of sections taken from several. */
  outline: SectionPlan[] | null;
  /** One per outline section. */
  sectionStates: SectionState[];
  proposal: { index: number; value: Proposal } | null;
};

export const INITIAL_FLOW: FlowState = {
  v: 1,
  active: false,
  step: "kind",
  skipped: [],
  kind: null,
  promise: "",
  way: null,
  pieces: [],
  turns: [],
  facts: [],
  struck: [],
  sources: [],
  gaps: [],
  shapes: [],
  mix: null,
  outline: null,
  sectionStates: [],
  proposal: null,
};

export type FlowAction =
  | { type: "load"; state: FlowState }
  | { type: "begin" }
  | { type: "leave" }
  | { type: "reset" }
  | { type: "chooseKind"; kind: PostKindId }
  | { type: "setPromise"; promise: string }
  | { type: "goto"; step: Step }
  | { type: "next" }
  | { type: "skip" }
  | { type: "back" }
  | { type: "chooseWay"; way: Way }
  | { type: "addPiece"; piece: Piece }
  | { type: "addFiles"; pieces: Piece[] }
  | { type: "removePiece"; id: string }
  | { type: "restorePiece"; from: FlowState }
  | { type: "askQuestion"; question: string }
  | { type: "answer"; text: string }
  | { type: "skipQuestion" }
  | { type: "laterQuestion" }
  | { type: "factsLoaded"; pieces: Piece[]; facts: Fact[]; gaps: string[] }
  | { type: "sourceRead"; note: Omit<SourceNote, "id"> }
  | { type: "sourceDropped"; id: string }
  | { type: "strike"; key: string }
  | { type: "restore"; key: string }
  | { type: "shapesLoaded"; shapes: Shape[] }
  | { type: "setMixing"; on: boolean }
  | { type: "toggleMix"; title: string }
  | { type: "useOutline"; sections: SectionPlan[] }
  | { type: "proposed"; index: number; value: Proposal }
  | { type: "accept" }
  | { type: "skipSection" }
  | { type: "discardProposal" };

/**
 * Every section the shapes offer, once each: shapes often share a title ("What I would do differently"), and a mix takes it
 * once, written from the facts any of the shapes gave it.
 */
export function mixChoices(shapes: Shape[]): SectionPlan[] {
  const byTitle = new Map<string, SectionPlan>();
  for (const section of shapes.flatMap((shape) => shape.sections)) {
    const seen = byTitle.get(section.title);
    byTitle.set(section.title, { title: section.title, purpose: seen?.purpose || section.purpose, factIds: [...new Set([...(seen?.factIds ?? []), ...section.factIds])] });
  }
  return [...byTitle.values()];
}

export const factKey = (fact: Pick<Fact, "source" | "quote">): string => `${fact.source}:${fact.quote}`;

export const liveFacts = (state: FlowState): Fact[] => state.facts.filter((fact) => !state.struck.includes(factKey(fact)));

/** What the server takes in one request (`api/ai/start_post.rs`). Refused as it is given, because a piece already in the flow is sent every time. */
export const MAX_PIECE_CHARS = 32 * 1024;
export const MAX_PIECES = 40;
const MAX_MATERIAL_CHARS = 360_000;

/** Why `text` cannot be added to the material, or `null` when it can. */
export function pieceProblem(text: string, pieces: Piece[]): string | null {
  if (text.length > MAX_PIECE_CHARS) return `One piece holds ${MAX_PIECE_CHARS.toLocaleString("en")} characters and this is ${text.length.toLocaleString("en")}. Paste it in parts, or only the part the post needs.`;
  const given = pieces.reduce((sum, piece) => sum + piece.text.length, 0);
  return pieces.length >= MAX_PIECES || given + text.length > MAX_MATERIAL_CHARS ? "That is as much material as one post can take. Make the outline from what is here." : null;
}

/**
 * The facts of a new run, where one found before keeps its id and a new one gets an id no other had. The server numbers each run from
 * `f1`, and an outline made before the run names its facts by id.
 */
function withKeptIds(found: Fact[], before: Fact[]): Fact[] {
  const known = new Map(before.map((fact) => [factKey(fact), fact.id]));
  let last = Math.max(0, ...before.map((fact) => Number(fact.id.slice(1)) || 0));
  return found.map((fact) => {
    const id = known.get(factKey(fact)) ?? `f${(last += 1)}`;
    known.delete(factKey(fact));
    return { ...fact, id };
  });
}

/** The state with only these facts: a section keeps the ones that are still there. */
function withFacts(state: FlowState, facts: Fact[]): FlowState {
  const found = new Set(facts.map((fact) => fact.id));
  const still = (section: SectionPlan): SectionPlan => ({ ...section, factIds: section.factIds.filter((id) => found.has(id)) });
  return {
    ...state,
    facts,
    shapes: state.shapes.map((shape) => ({ ...shape, sections: shape.sections.map(still) })),
    mix: state.mix?.map(still) ?? null,
    outline: state.outline?.map(still) ?? null,
  };
}

const stepAfter = (step: Step): Step => STEPS[Math.min(STEPS.indexOf(step) + 1, STEPS.length - 1)];
const stepBefore = (step: Step): Step => STEPS[Math.max(STEPS.indexOf(step) - 1, 0)];

/** The index of the first section still to do, or `null` when every section is accepted or skipped. */
export function currentSection(state: FlowState): number | null {
  const at = state.sectionStates.findIndex((section) => section === "todo" || section === "proposed");
  return at < 0 ? null : at;
}

export function flowReducer(state: FlowState, action: FlowAction): FlowState {
  switch (action.type) {
    case "load":
      return action.state;
    case "begin":
      return { ...state, active: true };
    case "leave":
      return { ...state, active: false };
    case "reset":
      return { ...INITIAL_FLOW, active: true };
    case "chooseKind":
      return { ...state, kind: action.kind };
    case "setPromise":
      return { ...state, promise: action.promise };
    case "goto":
      return { ...state, step: action.step };
    case "next": {
      const skipped = state.skipped.filter((step) => step !== state.step);
      return { ...state, skipped, step: stepAfter(state.step) };
    }
    case "skip":
      return { ...state, skipped: state.skipped.includes(state.step) ? state.skipped : [...state.skipped, state.step], step: stepAfter(state.step) };
    case "back":
      return { ...state, step: stepBefore(state.step) };
    case "chooseWay":
      return { ...state, way: action.way };
    case "addPiece":
      return { ...state, pieces: [...state.pieces, action.piece] };
    case "addFiles": {
      const given = new Map(action.pieces.map((piece) => [piece.id, piece]));
      const kept = state.pieces.map((piece) => given.get(piece.id) ?? piece);
      const added = action.pieces.filter((piece) => !state.pieces.some((each) => each.id === piece.id));
      return { ...state, pieces: [...kept, ...added] };
    }
    case "removePiece": {
      const without = { ...state, pieces: state.pieces.filter((piece) => piece.id !== action.id) };
      return withFacts(without, state.facts.filter((fact) => fact.source !== action.id));
    }
    case "restorePiece": {
      const { pieces, facts, shapes, mix, outline } = action.from;
      return { ...state, pieces, facts, shapes, mix, outline };
    }
    case "askQuestion":
      return { ...state, turns: [...state.turns, { question: action.question, answer: null, later: false }] };
    case "answer": {
      const index = state.turns.length - 1;
      if (index < 0) return state;
      const turns = state.turns.map((turn, at) => (at === index ? { ...turn, answer: action.text, later: false } : turn));
      const piece: Piece = { id: `a${state.pieces.filter((each) => each.question !== undefined).length + 1}`, question: state.turns[index].question, text: action.text };
      return { ...state, turns, pieces: [...state.pieces, piece] };
    }
    case "skipQuestion":
      return { ...state, turns: state.turns.map((turn, at) => (at === state.turns.length - 1 ? { ...turn, answer: null, later: false } : turn)) };
    case "laterQuestion":
      return { ...state, turns: state.turns.map((turn, at) => (at === state.turns.length - 1 ? { ...turn, later: true } : turn)) };
    case "factsLoaded": {
      return { ...withFacts(state, withKeptIds(action.facts, state.facts)), pieces: action.pieces, gaps: action.gaps };
    }
    case "sourceRead": {
      const last = Math.max(0, ...state.sources.map((each) => Number(each.id.slice(1)) || 0));
      // The same paper read again replaces its notes; pasted text has nothing to tell it by.
      const url = action.note.reference?.url;
      const again = state.sources.find((each) => url !== undefined && each.reference?.url === url);
      return { ...state, sources: [...state.sources.filter((each) => each !== again), { ...action.note, id: again?.id ?? `s${last + 1}` }] };
    }
    case "sourceDropped":
      return { ...state, sources: state.sources.filter((each) => each.id !== action.id) };
    case "strike":
      return { ...state, struck: state.struck.includes(action.key) ? state.struck : [...state.struck, action.key] };
    case "restore":
      return { ...state, struck: state.struck.filter((key) => key !== action.key) };
    case "shapesLoaded":
      // New shapes are shown where they are picked, whether they were asked for from the facts or again from the outline step.
      return { ...state, shapes: action.shapes, mix: null, step: "outline", skipped: state.skipped.filter((step) => step !== state.step) };
    case "setMixing":
      return { ...state, mix: action.on ? (state.mix ?? []) : null };
    case "toggleMix": {
      const mix = state.mix ?? [];
      if (mix.some((section) => section.title === action.title)) return { ...state, mix: mix.filter((section) => section.title !== action.title) };
      const chosen = mixChoices(state.shapes).find((section) => section.title === action.title);
      return chosen ? { ...state, mix: [...mix, chosen] } : state;
    }
    case "useOutline":
      return { ...state, outline: action.sections, sectionStates: action.sections.map(() => "todo"), proposal: null, step: "draft", skipped: state.skipped.filter((step) => step !== "outline") };
    case "proposed":
      return { ...state, sectionStates: state.sectionStates.map((each, at) => (at === action.index ? "proposed" : each)), proposal: { index: action.index, value: action.value } };
    case "accept":
      return state.proposal ? { ...state, sectionStates: state.sectionStates.map((each, at) => (at === state.proposal!.index ? "accepted" : each)), proposal: null } : state;
    case "skipSection": {
      const at = currentSection(state);
      return at === null ? state : { ...state, sectionStates: state.sectionStates.map((each, index) => (index === at ? "skipped" : each)), proposal: null };
    }
    case "discardProposal":
      return state.proposal ? { ...state, sectionStates: state.sectionStates.map((each, at) => (at === state.proposal!.index ? "todo" : each)), proposal: null } : state;
  }
}

export type StepStatus = "done" | "skipped" | "on" | "todo";

/** The strip's five cells. Steps before the current one are done or skipped; the current one is on. */
export function stepStatuses(state: FlowState): Record<Step, StepStatus> {
  const here = STEPS.indexOf(state.step);
  return Object.fromEntries(STEPS.map((step, at) => [step, at < here ? (state.skipped.includes(step) ? "skipped" : "done") : at === here ? "on" : "todo"])) as Record<Step, StepStatus>;
}

/** The interview's questions that were asked, answered or not, as the "question 6 of about 10" counter reads them. */
export const questionsAsked = (state: FlowState): number => state.turns.length;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Reads a stored state back, field by field: anything unrecognised falls back to the starting value, so a stale or edited value cannot break the editor. */
export function parseFlow(raw: string | null): FlowState {
  if (!raw) return INITIAL_FLOW;
  let stored: unknown;
  try {
    stored = JSON.parse(raw);
  } catch {
    return INITIAL_FLOW;
  }
  if (!isRecord(stored) || stored.v !== 1) return INITIAL_FLOW;
  const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
  const step = STEPS.find((each) => each === stored.step) ?? "kind";
  const outline = Array.isArray(stored.outline) ? (stored.outline as SectionPlan[]) : null;
  const sectionStates = list<SectionState>(stored.sectionStates);
  return {
    v: 1,
    active: stored.active === true,
    step,
    skipped: list<Step>(stored.skipped).filter((each) => STEPS.includes(each)),
    kind: isPostKind(stored.kind) ? stored.kind : null,
    promise: typeof stored.promise === "string" ? stored.promise : "",
    way: stored.way === "material" || stored.way === "interview" ? stored.way : null,
    pieces: list<Piece>(stored.pieces),
    turns: list<Turn>(stored.turns),
    facts: list<Fact>(stored.facts),
    struck: list<string>(stored.struck),
    sources: list<SourceNote>(stored.sources),
    gaps: list<string>(stored.gaps),
    shapes: list<Shape>(stored.shapes),
    mix: Array.isArray(stored.mix) ? (stored.mix as SectionPlan[]) : null,
    outline,
    sectionStates: outline && sectionStates.length === outline.length ? sectionStates : outline ? outline.map(() => "todo") : [],
    proposal: isRecord(stored.proposal) && typeof stored.proposal.index === "number" && isRecord(stored.proposal.value) ? (stored.proposal as FlowState["proposal"]) : null,
  };
}

export const flowStorageKey = (tab: string): string => `start-post:${tab}`;

/** Takes the flow along when a draft gets its first address or a new one, so it keeps its place and the next new post starts clean. */
export function moveFlow(from: string, to: string): void {
  try {
    const kept = localStorage.getItem(flowStorageKey(from));
    if (kept === null) return;
    localStorage.setItem(flowStorageKey(to), kept);
    localStorage.removeItem(flowStorageKey(from));
  } catch {
    // Storage blocked: there is no stored flow to take along.
  }
}
