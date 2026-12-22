import { Extension, type Editor, type JSONContent } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { DOMSerializer, Fragment, type Slice, type Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Step, StepMap, StepResult, type Mappable } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { recordOutcome } from "../../../lib/admin/outcomes";
import type { KeptRewrite } from "../../../lib/editor/waitingRewrites";
import { diffWords, type DiffOp } from "../../../lib/editor/wordDiff";

/**
 * AI suggestions shown in the text before they're taken (the board's "Editor · block diff" and "continue
 * writing"):
 *
 * - **rewrites**: one per block (or per selected range inside a block), each a word-level diff the
 *   author accepts, rejects or tweaks on its own. A block edited since the proposal was made is marked
 *   out of date, with the diff taken against what is there now; the other blocks are unaffected;
 * - **ghost text** at the cursor: a continuation in grey, taken with Tab;
 * - **waiting signs**: the text an answer is being written for shimmers, with a line under it that can stop the request.
 *
 * Suggestions live in plugin state, not the document, so they never reach a save or the undo history
 * until accepted. Each accepted block is its own undo step.
 *
 * This is the one store of everything that waits on the draft, and every position in it is mapped through every
 * transaction. Proposals are added and removed one by one (`putRewrites`, `removeRewrites`; a newer one for the same
 * words takes the older one's place). Rejecting is a step of the editor's history, so ⌘Z or `restoreRewrite` brings the
 * card back. A staged edit leaves the server only when its card is rejected, or applied and then saved. An answer still
 * being written finds its range where the author's edits have moved it (`trackRange`).
 */

export type DiffLayout = "inline" | "side";

/** What a continuation is counted as among the accepted and rejected answers. */
const CONTINUE = "Continue writing";

export type Rewrite = {
  id: string;
  from: number;
  to: number;
  /** The new text as the editor's inline content (read from the AI's Markdown). */
  content: JSONContent[];
  /** Plain text of the new content, for the diff. */
  text: string;
  /** The text of the range when the proposal was made; a range that no longer reads this is out of date. */
  original: string;
  /** What produced it: "Shorten", "Rewrite", "Review" ... */
  kind: string;
  /** What the model was told, so Tweak asks again from the text now there. Proposals that were not asked for in words (a review finding) have none and cannot be tweaked. */
  instruction?: string;
  /** The author's tweaks so far ("shorter", "plainer"), so a tweak asks again from the current text. */
  tweaks: string[];
  /** The words that change between the text now in the range and `text`. */
  ops: DiffOp[];
  /** The author edited the range after the proposal was made. */
  stale: boolean;
  /** What a check found wrong with the answer ("this changes more than comments"); the card says so and Accept stays the author's call. */
  warning?: string;
  /** The id of the server's staged edit this card shows. */
  staged?: string;
  /** For a rewrite made to shorten: what the sentences it drops are kept under among the cuttings. */
  cutAs?: string;
  /** Where its words ended before their paragraph was split, so that joining it again gives the card the whole of them back. */
  splitEnd?: number;
};

/** A continuation as the editor's inline content, with the spaces that join it to the words on both sides. */
export type Ghost = { pos: number; content: JSONContent[] };

/** A staged edit applied to the draft and not yet saved: where it went and what was there before. */
type Applied = { staged: string; from: number; to: number; before: Slice };

type Range = { from: number; to: number };

/** What a press of an AI button is called while it is being answered, and which press it was. */
type Waiting = { request: string; label: string };

/** A tracked range; with `waiting` it also shows that an answer about it is being written. */
type Target = Range & { original: Slice; lost: boolean; waiting?: Waiting };

/** `rewrites` are the proposals waiting, in document order; `rejected` are those the author turned down and can still bring back. */
export type AiSuggestionState = { rewrites: Rewrite[]; rejected: Rewrite[]; applied: Applied[]; targets: Record<string, Target>; layout: DiffLayout; ghost: Ghost | null };

export const aiSuggestionKey = new PluginKey<AiSuggestionState>("aiSuggestion");

type Meta = {
  /** Adds rewrites; each takes the place of one with the same id or over any of the same words. */
  put?: Rewrite[];
  remove?: string[];
  /** The rewrite this transaction writes into the draft. */
  accept?: string;
  /** Staged edits the server no longer holds. */
  forget?: string[];
  track?: { id: string; waiting?: Waiting } & Range;
  release?: string;
  layout?: DiffLayout;
  ghost?: Ghost | null;
};

declare module "@tiptap/core" {
  interface Storage {
    aiSuggestion: {
      /** The server's side of the staged edits shown as cards; null when the post has none. */
      staged: { want: (id: string, onServer: boolean) => void } | null;
      /** How to stop each press that is being answered. */
      stops: Map<string, () => void>;
      /** Told of a rewrite just before it takes the place of the words it is over. */
      accepting: ((rewrite: Rewrite) => void) | null;
    };
  }
  interface Commands<ReturnType> {
    aiSuggestion: {
      putRewrites: (rewrites: Rewrite[]) => ReturnType;
      /** Takes rewrites away because what proposed them is settled elsewhere; unlike a reject, nothing is judged or undone. */
      removeRewrites: (ids: string[]) => ReturnType;
      forgetStaged: (ids: string[]) => ReturnType;
      /** Takes one rewrite (the one with `id`, else the one the caret is in, else the first). */
      acceptRewrite: (id?: string) => ReturnType;
      rejectRewrite: (id: string) => ReturnType;
      restoreRewrite: (id: string) => ReturnType;
      setDiffLayout: (layout: DiffLayout) => ReturnType;
      showGhost: (ghost: Ghost) => ReturnType;
      acceptGhost: () => ReturnType;
      dismissGhost: () => ReturnType;
      /** Stops one press that is being answered. */
      stopAsking: (request: string) => ReturnType;
      /** Rejects every rewrite and drops the ghost text. */
      dismissSuggestion: () => ReturnType;
    };
  }
}

/** Moves one proposal into or out of the rejected ones as a step of its own, so the editor's undo reaches it. The text is not touched. */
class RejectStep extends Step {
  constructor(
    readonly id: string,
    readonly rejected: boolean,
  ) {
    super();
  }

  apply(doc: ProseNode) {
    return StepResult.ok(doc);
  }

  invert() {
    return new RejectStep(this.id, !this.rejected);
  }

  map(_mapping: Mappable) {
    return this;
  }

  getMap() {
    return StepMap.empty;
  }

  toJSON() {
    return { stepType: "aiReject", id: this.id, rejected: this.rejected };
  }
}

const EMPTY: AiSuggestionState = { rewrites: [], rejected: [], applied: [], targets: {}, layout: "inline", ghost: null };

export function aiSuggestion(state: EditorState): AiSuggestionState {
  return aiSuggestionKey.getState(state) ?? EMPTY;
}

let nextId = 0;

/** A rewrite of `from`–`to` to `content`, with its diff against the text there now. */
export function createRewrite(
  doc: ProseNode,
  part: { from: number; to: number; content: JSONContent[]; kind: string; instruction?: string; tweaks?: string[]; warning?: string; cutAs?: string },
): Rewrite {
  const original = doc.textBetween(part.from, part.to);
  const text = part.content.map((node) => node.text ?? "").join("");
  nextId += 1;
  return { id: `rw-${nextId}`, ...part, tweaks: part.tweaks ?? [], text, original, ops: diffWords(original, text), stale: false };
}

/** Whether the transaction writes an accepted rewrite into the draft. */
export const isAcceptance = (tr: Transaction) => (tr.getMeta(aiSuggestionKey) as Meta | undefined)?.accept !== undefined;

/** What to keep of a waiting rewrite so that `restoredRewrite` can show it again after a reload. */
export function keptRewrite(doc: ProseNode, { from, to, original, content, kind, instruction, tweaks, warning, cutAs }: Rewrite): KeptRewrite {
  return { from, to, current: doc.textBetween(from, to), original, content, kind, instruction, tweaks, warning, cutAs };
}

/** A kept rewrite over `from`–`to`, still marked out of date if the author had edited its words. */
export function restoredRewrite(doc: ProseNode, { current, original, ...part }: KeptRewrite): Rewrite {
  return { ...createRewrite(doc, part), original, stale: current !== original };
}

/** Takes every waiting rewrite, each as its own undo step; the last block goes first, so taking one never moves the range of the next. */
export function acceptAllRewrites(editor: Editor): boolean {
  const ids = [...aiSuggestion(editor.state).rewrites].reverse().map((rewrite) => rewrite.id);
  for (const id of ids) editor.commands.acceptRewrite(id);
  return ids.length > 0;
}

/** The rewrite with the caret (or selection start) inside it, else the first. */
function pickRewrite(state: EditorState, id?: string): Rewrite | undefined {
  const { rewrites } = aiSuggestion(state);
  if (id) return rewrites.find((rewrite) => rewrite.id === id);
  const caret = state.selection.from;
  return rewrites.find((rewrite) => caret >= rewrite.from && caret <= rewrite.to) ?? rewrites[0];
}

/** A rewrite carried through a transaction: the range follows the edits, and an edit inside it marks it out of date. */
export function carried(rewrite: Rewrite, tr: Transaction): Rewrite | null {
  let from = tr.mapping.map(rewrite.from, -1);
  let to = tr.mapping.map(rewrite.to, 1);
  let splitEnd = rewrite.splitEnd === undefined ? undefined : tr.mapping.map(rewrite.splitEnd, 1);
  const { doc } = tr;
  const $from = doc.resolve(from);
  const $to = doc.resolve(to);
  const kept = !tr.mapping.mapResult(rewrite.from, 1).deletedAfter && !tr.mapping.mapResult(rewrite.to, -1).deletedBefore;
  if (splitEnd !== undefined && splitEnd > from && $from.sameParent(doc.resolve(splitEnd))) {
    to = splitEnd;
    splitEnd = undefined;
  } else if (kept && $from.parent.isTextblock && !$from.sameParent($to)) {
    // A split (Enter, a pasted paragraph break) leaves the words in two blocks: the card stays with the first that has any.
    if (from < $from.end()) {
      splitEnd ??= to;
      to = $from.end();
    } else {
      from = $to.start();
    }
  }
  return placed({ ...rewrite, from, to, splitEnd }, doc);
}

/** `rewrite` measured against `doc`; null when its range is no longer words inside one text block. */
function placed(rewrite: Rewrite, doc: ProseNode): Rewrite | null {
  const { from, to } = rewrite;
  // Replacing the whole draft collapses a range to the document level: its words are gone, and there is no block to put a card after.
  const $from = to > from ? doc.resolve(from) : null;
  if (!$from?.parent.isTextblock || !$from.sameParent(doc.resolve(to))) return null;
  const current = doc.textBetween(from, to);
  const stale = current !== rewrite.original;
  return { ...rewrite, stale, ops: stale ? diffWords(current, rewrite.text) : rewrite.ops };
}

/** `rewrites` with `added` among them in document order, in place of one with its id or over any of its words. */
function withRewrite(rewrites: Rewrite[], added: Rewrite): Rewrite[] {
  const others = rewrites.filter((rewrite) => rewrite.id !== added.id && (rewrite.to <= added.from || rewrite.from >= added.to));
  return [...others, added].sort((a, b) => a.from - b.from);
}

/** A tracked range follows edits around it without taking them in; a point stays before what is typed at it. */
function followed(target: Target, tr: Transaction): Target {
  const point = target.from === target.to;
  const start = tr.mapping.mapResult(target.from, point ? -1 : 1);
  const to = point ? start.pos : Math.max(start.pos, tr.mapping.map(target.to, -1));
  return { ...target, from: start.pos, to, lost: target.lost || (point && start.deletedAcross) };
}

/** A range of the draft held while an answer about it, or for it, is being written. */
export type TrackedRange = {
  /** Where the range is now, and whether what it held has changed (or the place itself was deleted). */
  now: () => Range & { changed: boolean };
  release: () => void;
};

/** Follows `range` through every edit until released. Tracking under an `id` again moves that hold to the new range. */
export function trackRange(editor: Editor, range: Range, id = `range-${(nextId += 1)}`, waiting?: Waiting): TrackedRange {
  const send = (meta: Meta) => {
    if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(aiSuggestionKey, meta));
  };
  send({ track: { id, from: range.from, to: range.to, ...(waiting ? { waiting } : {}) } });
  return {
    now: () => {
      const target = aiSuggestion(editor.state).targets[id];
      if (!target) return { ...range, changed: true };
      const { from, to, lost, original } = target;
      return { from, to, changed: lost || !editor.state.doc.slice(from, to).eq(original) };
    },
    release: () => send({ release: id }),
  };
}

/** One press of an AI button while it is being answered. */
export type Asking = {
  /** Fires when the author stops it. */
  signal: AbortSignal;
  /** Follows `range` as `trackRange` does, and shows on it that an answer is being written until it is released. */
  mark: (range: Range) => TrackedRange;
};

/** Runs one press's requests with a waiting sign on the text they are about, under one Stop. `null` when the author stopped it. */
export async function asking<T>(editor: Editor, label: string, run: (asking: Asking) => Promise<T>): Promise<T | null> {
  const request = `ask-${(nextId += 1)}`;
  const controller = new AbortController();
  const marks: TrackedRange[] = [];
  const mark = (range: Range) => {
    const held = trackRange(editor, range, `${request}-${marks.length}`, { request, label });
    marks.push(held);
    return held;
  };
  const { stops } = editor.storage.aiSuggestion;
  stops.set(request, () => controller.abort());
  try {
    const result = await run({ signal: controller.signal, mark });
    return controller.signal.aborted ? null : result;
  } catch (error) {
    if (controller.signal.aborted) return null;
    throw error;
  } finally {
    stops.delete(request);
    for (const held of marks) held.release();
  }
}

export type WaitingSign = { request: string; label: string; from: number; to: number };

/** The text being asked about now, in document order. */
export function waitingSigns(state: EditorState): WaitingSign[] {
  return Object.values(aiSuggestion(state).targets)
    .flatMap(({ waiting, from, to }) => (waiting ? [{ ...waiting, from, to }] : []))
    .sort((a, b) => a.from - b.from);
}

/** One sign per request: the last of its texts, where its line with Stop sits. */
export function lastSigns(state: EditorState): WaitingSign[] {
  return [...new Map(waitingSigns(state).map((sign) => [sign.request, sign])).values()];
}

/** Whether a transaction starts something of the assistant's that is only seen on the page: text being asked about, or new suggestions over it. */
export function showsOnPage(tr: Transaction): boolean {
  const meta = tr.getMeta(aiSuggestionKey) as Meta | undefined;
  return Boolean(meta?.track?.waiting || meta?.put?.some((rewrite) => !rewrite.staged));
}

/** The id of the rewrite a transaction wrote into the draft, if it did. */
export function acceptedBy(tr: Transaction): string | undefined {
  return (tr.getMeta(aiSuggestionKey) as Meta | undefined)?.accept;
}

/** The staged edits applied to the draft that it still holds: undone, or replaced along with the whole draft, they are not. */
export function appliedStaged(state: EditorState): string[] {
  const { doc } = state;
  return aiSuggestion(state).applied.flatMap(({ staged, from, to, before }) =>
    doc.resolve(from).parent.isTextblock && !doc.slice(from, to).eq(before) ? [staged] : [],
  );
}

/** Where each character of the text between `from` and `to` sits in the document. */
function textPositions(state: EditorState, from: number, to: number) {
  const runs: { pos: number; length: number }[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText) return;
    const start = Math.max(pos, from);
    const end = Math.min(pos + node.nodeSize, to);
    if (end > start) runs.push({ pos: start, length: end - start });
  });
  /** The position of character `offset`, or of the end of the text when it is past the last one. */
  const start = (offset: number) => {
    let left = offset;
    for (const run of runs) {
      if (left < run.length) return run.pos + left;
      left -= run.length;
    }
    return runs.length ? runs[runs.length - 1].pos + runs[runs.length - 1].length : from;
  };
  /** The position just after character `offset - 1`. */
  const end = (offset: number) => {
    if (offset <= 0) return from;
    let left = offset;
    for (const run of runs) {
      if (left <= run.length) return run.pos + left;
      left -= run.length;
    }
    return to;
  };
  return { start, end };
}

/** The decorations for a rewrite shown as a word-level diff. */
export function diffDecorations(state: EditorState, rewrite: Pick<Rewrite, "from" | "to"> & { id?: string }, ops: DiffOp[]): Decoration[] {
  const at = textPositions(state, rewrite.from, rewrite.to);
  const decorations: Decoration[] = [];
  let offset = 0;
  for (const op of ops) {
    if (op.op === "del") {
      const from = at.start(offset);
      const to = at.end(offset + op.text.length);
      if (to > from) decorations.push(Decoration.inline(from, to, { class: "ai-del" }));
      offset += op.text.length;
    } else if (op.op === "ins") {
      decorations.push(Decoration.widget(at.end(offset), () => insertedSpan(op.text), { side: 1, key: `ins-${rewrite.id ?? ""}-${offset}-${op.text}` }));
    } else {
      offset += op.text.length;
    }
  }
  return decorations;
}

function insertedSpan(text: string): HTMLElement {
  const span = document.createElement("span");
  span.className = "ai-ins";
  span.textContent = text;
  return span;
}

function ghostSpan(state: EditorState, ghost: Ghost): HTMLElement {
  const span = document.createElement("span");
  span.className = "ghosttx";
  DOMSerializer.fromSchema(state.schema).serializeFragment(Fragment.fromJSON(state.schema, ghost.content), {}, span);
  const kbd = document.createElement("kbd");
  kbd.textContent = "Tab";
  span.appendChild(kbd);
  return span;
}

/** The empty box a rewrite's card is rendered into, in the flow right after its block. */
function cardSlot(id: string): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "ag-slot";
  slot.dataset.aiPart = id;
  return slot;
}

/** The empty box the ghost text's Accept and Next buttons are rendered into, in the flow after the block it continues. */
function ghostSlot(): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "ag-slot";
  slot.dataset.aiGhost = "";
  return slot;
}

/** The empty box a waiting sign's line is rendered into, in the flow after the text it is about. */
function waitSlot(request: string): HTMLElement {
  const slot = document.createElement("div");
  slot.className = "ag-slot";
  slot.dataset.aiWait = request;
  return slot;
}

/** The position after the text block holding `pos`, where the card sits so it pushes the next block down instead of covering it. */
function afterBlock(state: EditorState, pos: number): number {
  const $pos = state.doc.resolve(pos);
  return $pos.depth > 0 ? $pos.after() : pos;
}

export const AiSuggestion = Extension.create({
  name: "aiSuggestion",

  addStorage() {
    return { staged: null as { want: (id: string, onServer: boolean) => void } | null, stops: new Map<string, () => void>(), accepting: null as ((rewrite: Rewrite) => void) | null };
  },

  addCommands() {
    const reject = (tr: Transaction, rewrites: Rewrite[]) => {
      // One undo step for what one press rejected, apart from the typing before it.
      closeHistory(tr);
      for (const rewrite of rewrites) {
        recordOutcome(rewrite.kind, "rejected");
        tr.step(new RejectStep(rewrite.id, true));
      }
    };
    return {
      putRewrites:
        (rewrites) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { put: rewrites, ghost: null } satisfies Meta);
          return true;
        },
      removeRewrites:
        (remove) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { remove } satisfies Meta);
          return true;
        },
      forgetStaged:
        (ids) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { forget: ids } satisfies Meta);
          return true;
        },
      acceptRewrite:
        (id) =>
        ({ editor, state, chain, dispatch }) => {
          const rewrite = pickRewrite(state, id);
          if (!rewrite) return false;
          if (dispatch) {
            recordOutcome(rewrite.kind, "accepted");
            editor.storage.aiSuggestion.accepting?.(rewrite);
          }
          return chain()
            .command(({ tr }) => {
              // One undo step per block, even when several are accepted in a row.
              closeHistory(tr);
              return true;
            })
            .setMeta(aiSuggestionKey, { accept: rewrite.id } satisfies Meta)
            .insertContentAt({ from: rewrite.from, to: rewrite.to }, rewrite.content)
            .run();
        },
      rejectRewrite:
        (id) =>
        ({ state, tr, dispatch }) => {
          const rewrite = aiSuggestion(state).rewrites.find((one) => one.id === id);
          if (!rewrite) return false;
          if (dispatch) reject(tr, [rewrite]);
          return true;
        },
      restoreRewrite:
        (id) =>
        ({ state, tr, dispatch }) => {
          if (!aiSuggestion(state).rejected.some((one) => one.id === id)) return false;
          if (dispatch) closeHistory(tr).step(new RejectStep(id, false));
          return true;
        },
      setDiffLayout:
        (layout) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { layout } satisfies Meta);
          return true;
        },
      showGhost:
        (ghost) =>
        ({ tr, dispatch }) => {
          if (dispatch) tr.setMeta(aiSuggestionKey, { ghost } satisfies Meta);
          return true;
        },
      acceptGhost:
        () =>
        ({ state, chain, dispatch }) => {
          const { ghost } = aiSuggestion(state);
          if (!ghost) return false;
          if (dispatch) recordOutcome(CONTINUE, "accepted");
          return chain().setMeta(aiSuggestionKey, { ghost: null } satisfies Meta).insertContentAt(ghost.pos, ghost.content).run();
        },
      dismissGhost:
        () =>
        ({ state, tr, dispatch }) => {
          if (!aiSuggestion(state).ghost) return false;
          if (dispatch) {
            recordOutcome(CONTINUE, "rejected");
            tr.setMeta(aiSuggestionKey, { ghost: null } satisfies Meta);
          }
          return true;
        },
      stopAsking: (request) => () => {
        const stop = this.storage.stops.get(request);
        stop?.();
        return stop !== undefined;
      },
      dismissSuggestion:
        () =>
        ({ state, tr, dispatch }) => {
          const current = aiSuggestion(state);
          if (current.rewrites.length === 0 && !current.ghost) return false;
          if (dispatch) {
            if (current.rewrites.length > 0) reject(tr, current.rewrites);
            tr.setMeta(aiSuggestionKey, { ghost: null } satisfies Meta);
          }
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.acceptGhost(),
      "Mod-Enter": () => this.editor.commands.acceptRewrite(),
      "Mod-Shift-Enter": () => acceptAllRewrites(this.editor),
      Escape: () => {
        const { state } = this.editor;
        const { rewrites, ghost } = aiSuggestion(state);
        // Ghost text goes first, so that waving it away rejects nothing that waits beside it.
        if (ghost) return this.editor.commands.dismissGhost();
        const caret = state.selection.from;
        // A request can be stopped from the text it is about, or from anywhere when nothing else waits for an answer.
        const signs = waitingSigns(state).filter((sign) => rewrites.length === 0 || (caret >= sign.from && caret <= sign.to));
        if (signs.length > 0) return [...new Set(signs.map((sign) => sign.request))].map((request) => this.editor.commands.stopAsking(request)).some(Boolean);
        const here = rewrites.length > 1 ? rewrites.find((rewrite) => caret >= rewrite.from && caret <= rewrite.to) : undefined;
        return here ? this.editor.commands.rejectRewrite(here.id) : this.editor.commands.dismissSuggestion();
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<AiSuggestionState>({
        key: aiSuggestionKey,
        state: {
          init: () => EMPTY,
          apply(tr, value, before) {
            const meta = tr.getMeta(aiSuggestionKey) as Meta | undefined;
            let { rewrites, rejected, applied, targets, layout, ghost } = value;
            if (tr.docChanged) {
              // Typing anywhere drops ghost text (it continued the old cursor position); a rewrite follows the
              // edits and is marked out of date when one lands inside it.
              if (tr.doc !== tr.before) ghost = null;
              rewrites = rewrites.flatMap((rewrite) => carried(rewrite, tr) ?? []);
              // A rejected one is kept even without a place: undoing the edit that took its words comes before undoing the reject.
              rejected = rejected.map((rewrite) => carried(rewrite, tr) ?? { ...rewrite, from: tr.mapping.map(rewrite.from, -1), to: tr.mapping.map(rewrite.to, 1), splitEnd: undefined });
              applied = applied.map((edit) => ({ ...edit, from: tr.mapping.map(edit.from, -1), to: tr.mapping.map(edit.to, 1) }));
              targets = Object.fromEntries(Object.entries(targets).map(([id, target]) => [id, followed(target, tr)]));
            }
            for (const step of tr.steps) {
              if (!(step instanceof RejectStep)) continue;
              const moved = (step.rejected ? rewrites : rejected).find((rewrite) => rewrite.id === step.id);
              if (!moved) continue;
              if (step.rejected) {
                rewrites = rewrites.filter((rewrite) => rewrite !== moved);
                rejected = [...rejected, moved];
              } else {
                const back = placed(moved, tr.doc);
                if (!back) continue;
                rejected = rejected.filter((rewrite) => rewrite !== moved);
                rewrites = withRewrite(rewrites, back);
              }
            }
            if (!meta) return { rewrites, rejected, applied, targets, layout, ghost };
            const { put, remove, accept, forget, track, release } = meta;
            const accepted = value.rewrites.find((rewrite) => rewrite.id === accept);
            if (accepted) {
              rewrites = rewrites.filter((rewrite) => rewrite.id !== accept);
              if (accepted.staged) {
                const { from, to, staged } = accepted;
                applied = [...applied, { staged, from: tr.mapping.map(from, -1), to: tr.mapping.map(to, 1), before: before.doc.slice(from, to) }];
              }
            }
            for (const added of put ?? []) {
              rewrites = withRewrite(rewrites, added);
              rejected = rejected.filter((rewrite) => rewrite.id !== added.id);
            }
            if (remove) rewrites = rewrites.filter((rewrite) => !remove.includes(rewrite.id));
            if (forget) applied = applied.filter((edit) => !forget.includes(edit.staged));
            if (track) targets = { ...targets, [track.id]: { from: track.from, to: track.to, original: tr.doc.slice(track.from, track.to), lost: false, waiting: track.waiting } };
            if (release) targets = Object.fromEntries(Object.entries(targets).filter(([id]) => id !== release));
            if (meta.layout) layout = meta.layout;
            if (meta.ghost !== undefined) ghost = meta.ghost;
            return { rewrites, rejected, applied, targets, layout, ghost };
          },
        },
        props: {
          decorations(state) {
            const { rewrites, layout, ghost } = aiSuggestion(state);
            const decorations: Decoration[] = [];
            for (const rewrite of rewrites) {
              if (layout === "inline") decorations.push(...diffDecorations(state, rewrite, rewrite.ops));
              else decorations.push(Decoration.inline(rewrite.from, rewrite.to, { class: "ai-target" }));
              decorations.push(
                Decoration.widget(afterBlock(state, rewrite.to), () => cardSlot(rewrite.id), {
                  side: 1,
                  key: `slot-${rewrite.id}`,
                  // The card holds inputs and buttons; the editor must not take their keys or clicks.
                  stopEvent: () => true,
                  ignoreSelection: true,
                }),
              );
            }
            for (const { from, to } of waitingSigns(state)) if (to > from) decorations.push(Decoration.inline(from, to, { class: "k-shim" }));
            for (const { request, to } of lastSigns(state)) {
              decorations.push(Decoration.widget(afterBlock(state, to), () => waitSlot(request), { side: 1, key: request, stopEvent: () => true, ignoreSelection: true }));
            }
            if (ghost) {
              decorations.push(Decoration.widget(ghost.pos, () => ghostSpan(state, ghost), { side: 1, key: `ghost-${JSON.stringify(ghost.content)}` }));
              decorations.push(
                Decoration.widget(afterBlock(state, ghost.pos), ghostSlot, { side: 1, key: "ghost-slot", stopEvent: () => true, ignoreSelection: true }),
              );
            }
            return decorations.length ? DecorationSet.create(state.doc, decorations) : null;
          },
        },
      }),
    ];
  },
});
