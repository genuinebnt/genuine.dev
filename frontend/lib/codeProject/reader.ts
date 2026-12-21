import { unfoldFor, type FoldRegion } from "./fold";
import type { LineRange } from "./ranges";
import { parseRanges } from "./ranges";
import { DEFAULT_VIEW, type ViewOptions } from "./viewOptions";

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
  /** The reader's own view options (wrap, numbers, dimming, size, diff or result). */
  readonly view: ViewOptions;
  /** Foldable blocks per file, found once from the text. */
  readonly regions: Readonly<Record<string, readonly FoldRegion[]>>;
  /** Start lines of the folds that are closed, per file. */
  readonly folded: Readonly<Record<string, readonly number[]>>;
  /** Lines the reader picked in the gutter; `anchor` is where a Shift-click extends from. */
  readonly selection: { readonly file: string; readonly from: number; readonly to: number; readonly anchor: number } | null;
  /** A second file shown beside the active one, or `null`. */
  readonly split: string | null;
  /** The block is open as the full-size popup. */
  readonly expanded: boolean;
  /** On a narrow screen the popup shows one of its three parts at a time. */
  readonly pane: "code" | "files" | "steps";
  /** The typeahead or the project search over the code, or `null`. */
  readonly overlay: "quickOpen" | "find" | null;
  /** Files opened lately, newest first. */
  readonly recent: readonly string[];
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
  | { type: "closeSheet" }
  | { type: "openQuickOpen" }
  | { type: "openFind" }
  | { type: "closeOverlay" }
  | { type: "selectLine"; file: string; line: number; extend: boolean }
  | { type: "selectRange"; file: string; from: number; to: number }
  | { type: "clearSelection" }
  | { type: "toggleFold"; file: string; start: number }
  | { type: "foldAll"; file: string }
  | { type: "unfoldAll"; file: string }
  | { type: "setView"; patch: Partial<ViewOptions> }
  | { type: "toggleSplit" }
  | { type: "openToSide"; path: string }
  | { type: "setExpanded"; on: boolean }
  | { type: "setPane"; pane: ReaderState["pane"] };

/** How many recently opened files quick open remembers. */
const RECENT_LIMIT = 8;

/** How long Play holds each step. */
export const PLAY_STEP_MS = 2400;

/** The state the server's markup already shows: step 1 lit, its file open (plus the initial tabs). */
export function initialState(input: {
  files: readonly string[];
  steps: readonly Step[];
  open: readonly string[];
  active: string | null;
  regions?: Readonly<Record<string, readonly FoldRegion[]>>;
  view?: ViewOptions;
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
    view: input.view ?? DEFAULT_VIEW,
    regions: input.regions ?? {},
    folded: {},
    selection: null,
    split: null,
    expanded: false,
    pane: "code",
    overlay: null,
    recent: input.active ? [input.active] : [],
  };
}

function withFileOpen(state: ReaderState, path: string): ReaderState {
  if (!state.files.includes(path)) return state;
  // The file beside the active one swaps places with it instead of showing twice.
  const split = path === state.split ? (state.active !== path ? state.active : null) : state.split;
  return {
    ...state,
    open: state.open.includes(path) ? state.open : [...state.open, path],
    active: path,
    split,
    recent: [path, ...state.recent.filter((p) => p !== path)].slice(0, RECENT_LIMIT),
    selection: state.selection && (state.selection.file === path || state.selection.file === split) ? state.selection : null,
  };
}

/** Opens the folds that hide `ranges` in `file`, so a step or a hit is never lit behind a closed fold. */
function unfoldedFor(state: ReaderState, file: string, ranges: readonly LineRange[]): ReaderState {
  const closed = state.folded[file];
  const regions = state.regions[file];
  if (!closed || closed.length === 0 || !regions) return state;
  const lines = ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => from + i));
  const left = unfoldFor(regions, closed, lines);
  return left.length === closed.length ? state : { ...state, folded: { ...state.folded, [file]: left } };
}

/** Shows `file` where it already is (a step names a file the split pane has), or opens it in the main pane. */
function showFile(state: ReaderState, file: string): ReaderState {
  return file === state.split ? state : withFileOpen(state, file);
}

function atStep(state: ReaderState, requested: number): ReaderState {
  if (state.steps.length === 0) return state;
  const step = Math.max(0, Math.min(state.steps.length - 1, requested));
  const target = state.steps[step];
  return {
    ...unfoldedFor(showFile(state, target.file), target.file, target.ranges),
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
      return { ...withFileOpen(state, action.path), sheet: false, pane: "code" };
    case "closeTab": {
      const at = state.open.indexOf(action.path);
      if (at === -1) return state;
      const open = state.open.filter((p) => p !== action.path);
      // Closing the active tab moves to its neighbour; closing the last shows the empty state.
      const active = state.active === action.path ? (open[Math.min(at, open.length - 1)] ?? null) : state.active;
      const split = state.split === action.path || state.split === active ? null : state.split;
      return { ...state, open, active, split };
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
        ...unfoldedFor(showFile(state, action.file), action.file, action.ranges),
        step: null,
        focus: { file: action.file, ranges: action.ranges },
        playing: false,
      };
    case "openSheet":
      return { ...state, sheet: true, overlay: null };
    case "closeSheet":
      return { ...state, sheet: false };
    case "openQuickOpen":
      return { ...state, overlay: "quickOpen", sheet: false };
    case "openFind":
      return { ...state, overlay: "find", sheet: false };
    case "closeOverlay":
      return state.overlay === null ? state : { ...state, overlay: null };
    case "selectLine": {
      if (!state.files.includes(action.file) || action.line < 1) return state;
      const same = state.selection?.file === action.file;
      const anchor = action.extend && same && state.selection ? state.selection.anchor : action.line;
      return {
        ...state,
        selection: { file: action.file, from: Math.min(anchor, action.line), to: Math.max(anchor, action.line), anchor },
      };
    }
    case "selectRange": {
      const anchor = state.selection?.file === action.file ? state.selection.anchor : action.from;
      const from = Math.min(anchor, action.to);
      const to = Math.max(anchor, action.to);
      const old = state.selection;
      return old && old.file === action.file && old.from === from && old.to === to
        ? state
        : { ...state, selection: { file: action.file, from, to, anchor } };
    }
    case "clearSelection":
      return state.selection === null ? state : { ...state, selection: null };
    case "toggleFold": {
      const closed = state.folded[action.file] ?? [];
      const next = closed.includes(action.start) ? closed.filter((l) => l !== action.start) : [...closed, action.start];
      return { ...state, folded: { ...state.folded, [action.file]: next } };
    }
    case "foldAll":
      return { ...state, folded: { ...state.folded, [action.file]: (state.regions[action.file] ?? []).map((r) => r.start) } };
    case "unfoldAll":
      return { ...state, folded: { ...state.folded, [action.file]: [] } };
    case "setView":
      return { ...state, view: { ...state.view, ...action.patch } };
    case "toggleSplit": {
      if (state.split !== null) return { ...state, split: null };
      const other = [...state.open].reverse().find((p) => p !== state.active) ?? state.files.find((p) => p !== state.active);
      return other ? { ...state, split: other, open: state.open.includes(other) ? state.open : [...state.open, other] } : state;
    }
    case "openToSide": {
      if (!state.files.includes(action.path) || action.path === state.active) return state;
      return { ...state, split: action.path, open: state.open.includes(action.path) ? state.open : [...state.open, action.path] };
    }
    case "setExpanded":
      return state.expanded === action.on ? state : { ...state, expanded: action.on, pane: "code", overlay: null, sheet: false };
    case "setPane":
      return state.pane === action.pane ? state : { ...state, pane: action.pane };
  }
}

/** The line the keyboard folds from: the selection's first line, else the first lit line, else the top. */
export function cursorLine(state: ReaderState, file: string): number {
  if (state.selection?.file === file) return state.selection.from;
  if (state.focus?.file === file && state.focus.ranges.length > 0) return state.focus.ranges[0][0];
  return 1;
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
