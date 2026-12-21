import type { Check } from "./checks";

/** The five passes of "Edit in passes" (AGENT-PLAN N12): the checks that exist, taken in the order an editor would. */
export type PassId = "structure" | "facts" | "clarity" | "style" | "publish";

export const PASSES: { id: PassId; label: string }[] = [
  { id: "structure", label: "Structure" },
  { id: "facts", label: "Facts and code" },
  { id: "clarity", label: "Clarity" },
  { id: "style", label: "Style" },
  { id: "publish", label: "Before publish" },
];

/** One thing a pass asks you to look at: a check, or a step the kind of post still needs (which has no check behind it). */
export type PassItem = { id: string; kind: string; pass: PassId; title: string; detail: string; check: Check | null };

/** `wall-12`, `claim-12-c3` and `directive-4-x` are one kind each; "Ignore this kind" hides every item of it. */
export function kindOf(id: string): string {
  return id.replace(/-\d.*$/, "");
}

const FACT_KINDS = new Set(["claim", "mismatch", "syntax", "code"]);
const CLARITY_KINDS = new Set(["wall", "sentence", "repeat", "readability", "term", "series"]);
const STRUCTURE_KINDS = new Set(["heading", "no-headings", "need"]);
const STYLE_KINDS = new Set(["style", "drift"]);

export function passOf(id: string): PassId {
  const kind = kindOf(id);
  if (STRUCTURE_KINDS.has(kind)) return "structure";
  if (FACT_KINDS.has(kind) || kind === "code-summary") return "facts";
  if (CLARITY_KINDS.has(kind)) return "clarity";
  if (STYLE_KINDS.has(kind)) return "style";
  return "publish";
}

/** Every check placed in its pass, document order inside each (a check with no block comes last), plus the extra items. */
export function passItems(checks: Check[], extra: PassItem[] = []): PassItem[] {
  const fromChecks = checks.map<PassItem>((check) => ({ id: check.id, kind: kindOf(check.id), pass: passOf(check.id), title: check.title, detail: check.detail, check }));
  const position = (item: PassItem) => item.check?.pos ?? Number.MAX_SAFE_INTEGER;
  const rank = (item: PassItem) => PASSES.findIndex((pass) => pass.id === item.pass);
  return [...extra, ...fromChecks].sort((a, b) => rank(a) - rank(b) || position(a) - position(b));
}

export type PassState = {
  /** The pass the writer opened by hand; otherwise the first one with something left. */
  picked: PassId | null;
  skipped: PassId[];
  ignoredKinds: string[];
  /** Which item of the pass is showing; "Next item" moves it. */
  cursor: number;
};

export const FRESH_PASSES: PassState = { picked: null, skipped: [], ignoredKinds: [], cursor: 0 };

export type PassAction =
  | { type: "pick"; pass: PassId }
  | { type: "next" }
  | { type: "skip"; pass: PassId }
  | { type: "ignoreKind"; kind: string }
  /** Takes up what was saved for this draft. */
  | { type: "load"; state: PassState };

export function passReducer(state: PassState, action: PassAction): PassState {
  switch (action.type) {
    case "pick":
      return { ...state, picked: action.pass, skipped: state.skipped.filter((pass) => pass !== action.pass), cursor: 0 };
    case "next":
      return { ...state, cursor: state.cursor + 1 };
    case "skip":
      return { ...state, picked: null, skipped: state.skipped.includes(action.pass) ? state.skipped : [...state.skipped, action.pass], cursor: 0 };
    case "ignoreKind":
      return state.ignoredKinds.includes(action.kind) ? state : { ...state, ignoredKinds: [...state.ignoredKinds, action.kind], cursor: 0 };
    case "load":
      return action.state;
  }
}

/** The items still open in each pass: those whose kind has not been ignored. */
export function openItems(items: PassItem[], state: PassState): Record<PassId, PassItem[]> {
  const open: Record<PassId, PassItem[]> = { structure: [], facts: [], clarity: [], style: [], publish: [] };
  for (const item of items) if (!state.ignoredKinds.includes(item.kind)) open[item.pass].push(item);
  return open;
}

export type PassStatus = { id: PassId; label: string; state: "done" | "on" | "todo" | "skipped"; left: number };

/** A pass is done when its list is empty (or all ignored) and skipped when the writer said so; the current one is the picked pass, else the first not done. */
export function passStatuses(items: PassItem[], state: PassState): PassStatus[] {
  const open = openItems(items, state);
  const settled = (id: PassId) => open[id].length === 0 || state.skipped.includes(id);
  const current = state.picked ?? PASSES.find((pass) => !settled(pass.id))?.id ?? null;
  return PASSES.map(({ id, label }) => ({
    id,
    label,
    left: open[id].length,
    state: id === current ? "on" : state.skipped.includes(id) && open[id].length > 0 ? "skipped" : open[id].length === 0 ? "done" : "todo",
  }));
}

/** The item showing now: the cursor wraps round the pass's list. Null when nothing is left in the current pass. */
export function currentItem(items: PassItem[], state: PassState): { pass: PassId | null; item: PassItem | null; index: number; total: number } {
  const current = passStatuses(items, state).find((status) => status.state === "on")?.id ?? null;
  if (!current) return { pass: null, item: null, index: 0, total: 0 };
  const list = openItems(items, state)[current];
  if (list.length === 0) return { pass: current, item: null, index: 0, total: 0 };
  const index = state.cursor % list.length;
  return { pass: current, item: list[index], index, total: list.length };
}

/** Saved state is read back only if it has the shape; anything else starts the passes over. */
export function parsePassState(raw: string | null): PassState {
  if (!raw) return FRESH_PASSES;
  try {
    const value = JSON.parse(raw) as Partial<PassState>;
    const known = (pass: unknown): pass is PassId => PASSES.some((candidate) => candidate.id === pass);
    return {
      picked: known(value.picked) ? value.picked : null,
      skipped: Array.isArray(value.skipped) ? value.skipped.filter(known) : [],
      ignoredKinds: Array.isArray(value.ignoredKinds) ? value.ignoredKinds.filter((kind): kind is string => typeof kind === "string") : [],
      cursor: typeof value.cursor === "number" && value.cursor >= 0 ? Math.floor(value.cursor) : 0,
    };
  } catch {
    return FRESH_PASSES;
  }
}
