import type { LineRange } from "./ranges";
import { parseRanges } from "./ranges";

/** One walkthrough step: a file and the lines it points at (none: just the file). */
export interface Step {
  readonly file: string;
  readonly ranges: readonly LineRange[];
}

/** The reader's view of a project. Never saved; the document only holds files and steps. */
export interface ReaderState {
  /** Every file path, in document order. */
  readonly files: readonly string[];
  readonly steps: readonly Step[];
  /** Open tabs in the order they were opened. */
  readonly open: readonly string[];
  readonly active: string | null;
  /** The step showing, or `null` after a deep link or when the project has no steps. */
  readonly step: number | null;
  /** The lines lit in `focus.file`: a step's, or a deep link's. */
  readonly focus: { readonly file: string; readonly ranges: readonly LineRange[] } | null;
  readonly playing: boolean;
  /** Folders (with a trailing slash) the reader has collapsed. */
  readonly collapsed: readonly string[];
  readonly sheet: boolean;
}

export type ReaderAction =
  | { type: "openFile"; path: string }
  | { type: "closeTab"; path: string }
  | { type: "goToStep"; step: number }
  | { type: "next" }
  | { type: "back" }
  | { type: "restart" }
  | { type: "play" }
  | { type: "pause" }
  | { type: "tick" }
  | { type: "toggleFolder"; dir: string }
  | { type: "showLines"; file: string; ranges: readonly LineRange[] }
  | { type: "openSheet" }
  | { type: "closeSheet" };

/** How long Play holds each step. */
export const PLAY_STEP_MS = 2400;

/** The state the server's markup already shows: step 1 lit, its file open (plus the initial tabs). */
export function initialState(input: {
  files: readonly string[];
  steps: readonly Step[];
  open: readonly string[];
  active: string | null;
}): ReaderState {
  const first = input.steps[0];
  return {
    files: input.files,
    steps: input.steps,
    open: input.open,
    active: input.active,
    step: first ? 0 : null,
    focus: first ? { file: first.file, ranges: first.ranges } : null,
    playing: false,
    collapsed: [],
    sheet: false,
  };
}

function withFileOpen(state: ReaderState, path: string): ReaderState {
  if (!state.files.includes(path)) return state;
  return {
    ...state,
    open: state.open.includes(path) ? state.open : [...state.open, path],
    active: path,
  };
}

function atStep(state: ReaderState, requested: number): ReaderState {
  if (state.steps.length === 0) return state;
  const step = Math.max(0, Math.min(state.steps.length - 1, requested));
  const target = state.steps[step];
  return {
    ...withFileOpen(state, target.file),
    step,
    focus: { file: target.file, ranges: target.ranges },
  };
}

/** Back and Next: a manual move, which stops Play. Past either end nothing moves, so nothing is announced again. */
function stepBy(state: ReaderState, requested: number): ReaderState {
  if (requested < 0 || requested >= state.steps.length) return state.playing ? { ...state, playing: false } : state;
  return { ...atStep(state, requested), playing: false };
}

/** The one place the reader's state changes. Pure: no DOM, no timers. */
export function reduce(state: ReaderState, action: ReaderAction): ReaderState {
  switch (action.type) {
    case "openFile":
      return { ...withFileOpen(state, action.path), sheet: false };
    case "closeTab": {
      const at = state.open.indexOf(action.path);
      if (at === -1) return state;
      const open = state.open.filter((p) => p !== action.path);
      // Closing the active tab moves to its neighbour; closing the last shows the empty state.
      const active = state.active === action.path ? (open[Math.min(at, open.length - 1)] ?? null) : state.active;
      return { ...state, open, active };
    }
    case "goToStep":
      return atStep(state, action.step);
    case "next":
      return stepBy(state, (state.step ?? -1) + 1);
    case "back":
      return stepBy(state, (state.step ?? 1) - 1);
    case "restart":
      return { ...atStep(state, 0), playing: false };
    case "play": {
      if (state.steps.length === 0) return state;
      // Playing from the end starts over, as the diagram player does.
      const from = state.step === null || state.step >= state.steps.length - 1 ? atStep(state, 0) : state;
      return { ...from, playing: true };
    }
    case "pause":
      return { ...state, playing: false };
    case "tick": {
      if (!state.playing) return state;
      const last = state.steps.length - 1;
      if (state.step === null || state.step >= last) return { ...state, playing: false };
      const next = atStep(state, state.step + 1);
      return { ...next, playing: next.step !== null && next.step < last };
    }
    case "toggleFolder": {
      const collapsed = state.collapsed.includes(action.dir)
        ? state.collapsed.filter((d) => d !== action.dir)
        : [...state.collapsed, action.dir];
      return { ...state, collapsed };
    }
    case "showLines":
      return {
        ...withFileOpen(state, action.file),
        step: null,
        focus: { file: action.file, ranges: action.ranges },
        playing: false,
      };
    case "openSheet":
      return { ...state, sheet: true };
    case "closeSheet":
      return { ...state, sheet: false };
  }
}

/** A row is hidden when any folder above it is collapsed. `path` is a file path or `dir/`. */
export function isHiddenByFolder(path: string, collapsed: readonly string[]): boolean {
  return collapsed.some((dir) => path !== dir && path.startsWith(dir));
}

/**
 * `#<title-slug>:<path>:<lines>` → where to look. A link into the post's own code, so a reader can
 * share a line range. `null` for any other hash, or for a path the project does not have.
 */
export function parseDeepLink(
  hash: string,
  slug: string,
  files: readonly string[],
): { file: string; ranges: LineRange[] } | null {
  const body = hash.replace(/^#/, "");
  const prefix = `${slug}:`;
  if (!slug || !body.startsWith(prefix)) return null;
  let rest: string;
  try {
    rest = decodeURIComponent(body.slice(prefix.length));
  } catch {
    return null; // a stray `%` in someone else's link
  }
  const split = rest.lastIndexOf(":");
  if (split === -1) return null;
  const file = rest.slice(0, split);
  const ranges = parseRanges(rest.slice(split + 1));
  return files.includes(file) && ranges ? { file, ranges } : null;
}

/** The same link, for the "copy link" a reader takes from a line range. */
export function deepLinkHash(slug: string, file: string, ranges: readonly LineRange[]): string {
  const spec = ranges.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(",");
  return `#${slug}:${file}:${spec}`;
}
