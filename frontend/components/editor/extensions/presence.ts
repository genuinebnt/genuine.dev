import { Extension, type Editor } from "@tiptap/core";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { DiffOp } from "../../../lib/editor/wordDiff";
import { writtenKeys } from "../../../lib/keyNames";

/**
 * The assistant's presence in the draft (docs/redesign/AgentMotion.dc.html): the ring on the block it is on, the words it
 * struck and added, the blocks it wrote, the flash of an undo, and a change waiting for a yes, drawn in place. All of it is
 * decoration: nothing here reaches the document, a save or the undo history. A mark goes when the owner edits its block.
 */

/** A top-level block and where it starts and ends. */
export type Span = { from: number; to: number };

export type Ring = Span & {
  /** "Assistant · rewriting", shown on the ringed block; a group or a still (reduced motion) ring has none. */
  tag?: string;
  /** Reduced motion: a plain outline, no halo. */
  still: boolean;
};

export type Proposal = Span & {
  id: string;
  /** The word-level change of the block, when it is one text block; `null` shows the new text under the old. */
  ops: DiffOp[] | null;
  replacement: string;
  number: number;
  /** Its words were watched being written, so they do not fade in a second time. */
  seen?: boolean;
  /** The owner edited the block since: the change is not applied. */
  stale: boolean;
  /** How many changes of this draft wait for an answer, this one included. */
  waiting: number;
};

/** Words the model is still writing, drawn where they will go. Nothing of it is saved or in the document. */
export type Writing = {
  id: string;
  /** The words they replace, struck; `whole` strikes blocks rather than a stretch of one. */
  struck: (Span & { whole: boolean }) | null;
  at: number;
  /** In the line, or under a block. */
  shape: "line" | "block";
};

export type ProposalPresses = { acceptAll: () => void; accept: (id: string) => void; discard: (id: string) => void; again: (id: string) => void };

export type Marked =
  | { kind: "words"; from: number; to: number; /** The fade-in place; left out when the words were watched being written. */ step?: number }
  /** Words that are gone, shown struck where they were. */
  | { kind: "gone-words"; pos: number; text: string }
  | { kind: "added-block"; span: Span; label: string }
  /** A block that was taken out, drawn for the moment it shrinks away. */
  | { kind: "gone-block"; pos: number; text: string; id: string }
  | { kind: "flash"; span: Span; delay: number; tone: "undo" | "accept" | "outline" };

type State = { marks: DecorationSet; ring: Ring | null; proposal: Proposal | null; writing: Writing[] };

type Meta =
  | { t: "mark"; marked: Marked[] }
  | { t: "drop"; ids: string[] }
  | { t: "clear" }
  | { t: "ring"; ring: Ring | null }
  | { t: "propose"; proposal: Proposal | null }
  | { t: "stale" }
  | { t: "write"; writing: Writing[] };

const key = new PluginKey<State>("presence");

/** Words past this many fade in together with the last one, so a long rewrite never takes seconds to show. */
const MAX_STEPS = 40;

/** Each word of `text` with the space after it, so it can fade in on its own. */
export const wordsOf = (text: string): string[] => text.match(/^\s+|\S+\s*/g) ?? [];

/** The fade-in place of the `index`th of `total` words. */
export const stepOf = (index: number, total: number) => (total > MAX_STEPS ? Math.floor((index * MAX_STEPS) / total) : index);

function element(tag: string, className: string, text?: string): HTMLElement {
  const made = document.createElement(tag);
  made.className = className;
  made.contentEditable = "false";
  if (text !== undefined) made.textContent = text;
  return made;
}

function newWords(text: string, seen = false): HTMLElement {
  const box = element("span", "ai-ins");
  const words = wordsOf(text);
  words.forEach((word, index) => {
    const span = element("span", seen ? "" : "pr-w", word);
    span.style.setProperty("--i", String(stepOf(index, words.length)));
    box.append(span);
  });
  return box;
}

const block = (span: Span, attrs: Record<string, string>, spec: object) => Decoration.node(span.from, span.to, attrs, spec);

function decorate(marked: Marked[]): Decoration[] {
  return marked.flatMap((mark): Decoration[] => {
    switch (mark.kind) {
      case "words":
        return [Decoration.inline(mark.from, mark.to, mark.step === undefined ? { class: "ai-ins" } : { class: "ai-ins pr-w", style: `--i:${mark.step}` }, { presence: true })];
      case "gone-words":
        return [Decoration.widget(mark.pos, () => element("span", "ai-del", mark.text), { presence: true, side: -1, key: `del-${mark.pos}-${mark.text}` })];
      case "added-block":
        return [block(mark.span, { class: "pr-new", "data-pr-label": `✦ New ${mark.label} · added by assistant` }, { presence: true })];
      case "gone-block":
        return [Decoration.widget(mark.pos, () => element("div", "pr-gone", mark.text), { presence: true, side: -1, key: mark.id, id: mark.id })];
      case "flash":
        return [block(mark.span, { class: `pr-flash ${mark.tone}`, style: `--d:${mark.delay}ms` }, { presence: true, id: `flash` })];
    }
  });
}

/** One box round several blocks, which a decoration on each of them cannot draw: sized once the blocks are laid out. */
function groupRing(from: number, last: number): Decoration {
  return Decoration.widget(from, (view) => {
    const wrap = element("div", "pr-tagw");
    const box = element("div", "pr-ring pr-group");
    wrap.append(box);
    requestAnimationFrame(() => {
      const [top, bottom] = [view.nodeDOM(from), view.nodeDOM(last)];
      if (!(top instanceof HTMLElement) || !(bottom instanceof HTMLElement)) return;
      const start = top.getBoundingClientRect().top;
      box.style.top = `${start - wrap.getBoundingClientRect().top}px`;
      box.style.height = `${bottom.getBoundingClientRect().bottom - start}px`;
    });
    return wrap;
  }, { side: -1, key: `group-${from}-${last}`, ignoreSelection: true });
}

function ringOf(doc: ProseNode, ring: Ring): Decoration[] {
  const blocks: number[] = [];
  doc.forEach((node, pos) => {
    if (pos + node.nodeSize > ring.from && pos < ring.to) blocks.push(pos);
  });
  if (blocks.length === 0) return [];
  const out =
    blocks.length > 1
      ? [groupRing(blocks[0], blocks[blocks.length - 1])]
      : [Decoration.node(blocks[0], blocks[0] + doc.nodeAt(blocks[0])!.nodeSize, { class: ring.still ? "pr-ring still" : "pr-ring" })];
  if (ring.tag) {
    out.push(Decoration.widget(ring.from, () => {
      const wrap = element("div", "pr-tagw");
      wrap.append(element("span", "pr-tag", ring.tag));
      return wrap;
    }, { side: -1, key: `tag-${ring.tag}`, ignoreSelection: true }));
  }
  return out;
}

function button(label: string, className: string, press: () => void): HTMLElement {
  const made = element("button", className, label) as HTMLButtonElement;
  made.type = "button";
  // Pressing must not move the cursor into the draft first.
  made.addEventListener("mousedown", (event) => event.preventDefault());
  made.addEventListener("click", press);
  return made;
}

function proposalOf(doc: ProseNode, proposal: Proposal, presses: ProposalPresses | null): Decoration[] {
  const out: Decoration[] = [];
  const { from, to, ops, stale, id } = proposal;
  const node = doc.nodeAt(from);
  if (!stale && node) {
    if (ops && node.isTextblock) {
      // The ops are over the block's text, which in a plain text block is one position for one character.
      let at = from + 1;
      for (const op of ops) {
        if (op.op === "keep") at += op.text.length;
        else if (op.op === "del") {
          out.push(Decoration.inline(at, Math.min(at + op.text.length, to - 1), { class: "ai-del" }));
          at += op.text.length;
        } else {
          const text = op.text;
          out.push(Decoration.widget(Math.min(at, to - 1), () => newWords(text, proposal.seen), { side: 1, key: `ins-${id}-${at}`, ignoreSelection: true }));
        }
      }
    } else {
      out.push(Decoration.node(from, to, { class: "pr-old" }));
      out.push(Decoration.widget(to, () => {
        const wrap = element("div", "pr-after");
        wrap.append(newWords(proposal.replacement || "(removed)", proposal.seen));
        return wrap;
      }, { side: -1, key: `after-${id}`, ignoreSelection: true }));
    }
  }
  out.push(Decoration.widget(to, () => {
    if (!stale) {
      const acts = element("div", "k-ai-acts pr-acts");
      const accept = button("Accept ", "go", () => presses?.accept(id));
      accept.append(element("kbd", "pr-kbd", writtenKeys("⌘↵")));
      acts.append(accept, button("Discard", "", () => presses?.discard(id)));
      if (proposal.waiting > 1) acts.append(button(`Accept all ${proposal.waiting}`, "", () => presses?.acceptAll()));
      return acts;
    }
    const card = element("div", "pr-stale");
    const head = element("div", "ph");
    head.append(element("span", "", `Edit · ¶ ${proposal.number}`), element("span", "sp"), element("span", "tp", "out of date"));
    const acts = element("div", "k-ai-acts");
    acts.append(button("Ask again", "", () => presses?.again(id)), button("Discard", "", () => presses?.discard(id)));
    card.append(head, element("p", "", "You changed it, so it was not applied."), acts);
    return card;
  }, { side: 1, key: `acts-${id}-${stale}-${proposal.waiting}`, ignoreSelection: true, stopEvent: () => true }));
  return out;
}

/** The box of each text being written. It is filled from outside, so a word that arrives costs no document transaction. */
function boxOf(boxes: Boxes, id: string): HTMLElement {
  let box = boxes.get(id);
  if (!box) {
    box = element("span", "ai-ins");
    // Faded in once: the editor may put the box in the page again, which would start its animations over.
    box.addEventListener("animationend", (event) => (event.target as HTMLElement).classList.remove("pr-w"));
    boxes.set(id, box);
  }
  return box;
}

function writingOf(boxes: Boxes, { id, struck, at, shape }: Writing): Decoration[] {
  const out: Decoration[] = [];
  if (struck) out.push(struck.whole ? Decoration.node(struck.from, struck.to, { class: "pr-old" }) : Decoration.inline(struck.from, struck.to, { class: "ai-del" }));
  const draw = () => {
    if (shape === "line") return boxOf(boxes, id);
    const wrap = element("div", "pr-after");
    wrap.append(boxOf(boxes, id));
    return wrap;
  };
  return [...out, Decoration.widget(at, draw, { side: shape === "line" ? 1 : -1, key: `writing-${id}`, ignoreSelection: true })];
}

/** The ranges of the new document a transaction wrote. */
function written(transaction: Transaction): Span[] {
  const spans: Span[] = [];
  transaction.mapping.maps.forEach((map, index) => {
    map.forEach((_oldFrom, _oldTo, newFrom, newTo) => {
      const rest = transaction.mapping.slice(index + 1);
      spans.push({ from: rest.map(newFrom, -1), to: rest.map(newTo, 1) });
    });
  });
  return spans;
}

/** The top-level blocks a range touches, as one span. */
function around(doc: ProseNode, span: Span): Span {
  let { from, to } = span;
  doc.forEach((node, pos) => {
    const end = pos + node.nodeSize;
    if (pos < span.to && end > span.from) {
      from = Math.min(from, pos);
      to = Math.max(to, end);
    }
  });
  return { from, to };
}

function mapped(transaction: Transaction, span: Span): Span {
  return { from: transaction.mapping.map(span.from, -1), to: transaction.mapping.map(span.to, 1) };
}

function apply(transaction: Transaction, state: State, next: EditorState): State {
  let { marks, ring, proposal, writing } = state;
  if (transaction.docChanged) {
    marks = marks.map(transaction.mapping, transaction.doc);
    if (ring) ring = { ...ring, ...mapped(transaction, ring) };
    const touched = written(transaction);
    for (const span of touched) {
      const blocks = around(next.doc, span);
      // Inside a block only: an edit at the edge of a neighbour leaves this block's marks.
      marks = marks.remove(marks.find(blocks.from + 1, Math.max(blocks.from + 1, blocks.to - 1), (spec) => spec.presence === true));
    }
    if (proposal) {
      const at = mapped(transaction, proposal);
      const hit = touched.some((span) => span.from < at.to - 1 && span.to > at.from + 1);
      proposal = { ...proposal, ...at, stale: proposal.stale || hit };
    }
  }
  if (transaction.docChanged && writing.length > 0) {
    // The words come back where they belong with the next one that arrives; over what the owner is typing they never do.
    const touched = written(transaction);
    writing = writing.flatMap((item): Writing[] => {
      const at = transaction.mapping.map(item.at);
      const span = item.struck ? mapped(transaction, item.struck) : { from: at, to: at };
      const inTheWay = touched.some((hit) => hit.from <= span.to && hit.to >= span.from);
      return inTheWay ? [] : [{ ...item, at, struck: item.struck && { ...item.struck, ...span } }];
    });
  }
  const meta = transaction.getMeta(key) as Meta | undefined;
  switch (meta?.t) {
    case "mark":
      marks = marks.add(next.doc, decorate(meta.marked));
      break;
    case "drop":
      marks = marks.remove(marks.find(undefined, undefined, (spec) => meta.ids.includes(spec.id as string)));
      break;
    case "clear":
      marks = DecorationSet.empty;
      ring = null;
      proposal = null;
      writing = [];
      break;
    case "ring":
      ring = meta.ring;
      break;
    case "propose":
      proposal = meta.proposal;
      break;
    case "stale":
      if (proposal) proposal = { ...proposal, stale: true };
      break;
    case "write":
      writing = meta.writing;
      break;
  }
  return { marks, ring, proposal, writing };
}

type Boxes = Map<string, HTMLElement>;
type Held = { presses: ProposalPresses | null; boxes: Boxes };

declare module "@tiptap/core" {
  interface Storage {
    presence: Held;
  }
}

export const Presence = Extension.create<Record<string, never>, Held>({
  name: "presence",
  addStorage: () => ({ presses: null, boxes: new Map() }),
  addProseMirrorPlugins() {
    const storage = this.storage;
    return [
      new Plugin<State>({
        key,
        state: {
          init: () => ({ marks: DecorationSet.empty, ring: null, proposal: null, writing: [] }),
          apply: (transaction, state, _old, next) => apply(transaction, state, next),
        },
        props: {
          decorations(state) {
            const held = key.getState(state);
            if (!held) return null;
            const extra = [...(held.ring ? ringOf(state.doc, held.ring) : []), ...(held.proposal ? proposalOf(state.doc, held.proposal, storage.presses) : []), ...held.writing.flatMap((item) => writingOf(storage.boxes, item))];
            return extra.length > 0 ? held.marks.add(state.doc, extra) : held.marks;
          },
        },
      }),
    ];
  },
});

function send(editor: Editor, meta: Meta) {
  if (editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(key, meta).setMeta("addToHistory", false).setMeta("preventUpdate", true));
}

export const presence = {
  mark: (editor: Editor, marked: Marked[]) => send(editor, { t: "mark", marked }),
  drop: (editor: Editor, ids: string[]) => send(editor, { t: "drop", ids }),
  clear: (editor: Editor) => send(editor, { t: "clear" }),
  ring: (editor: Editor, ring: Ring | null) => send(editor, { t: "ring", ring }),
  propose: (editor: Editor, proposal: Proposal | null) => send(editor, { t: "propose", proposal }),
  write: (editor: Editor, writing: Writing[]) => send(editor, { t: "write", writing }),
  /** Puts what is known of a text in its box: what it already says stays, what is new fades in. `null` forgets the box. */
  say(editor: Editor, id: string, text: string | null) {
    const { boxes } = editor.storage.presence;
    if (text === null) return void boxes.delete(id);
    const box = boxOf(boxes, id);
    const said = box.textContent ?? "";
    if (said === text) return;
    const grew = text.startsWith(said);
    if (!grew) box.replaceChildren();
    wordsOf(grew ? text.slice(said.length) : text).forEach((word, index) => {
      const span = element("span", grew ? "pr-w" : "", word);
      span.style.setProperty("--i", String(Math.min(index, MAX_STEPS)));
      box.append(span);
    });
  },
  stale: (editor: Editor) => send(editor, { t: "stale" }),
  state: (state: EditorState): { ring: Ring | null; proposal: Proposal | null; writing: Writing[]; marked: boolean } => {
    const held = key.getState(state);
    return { ring: held?.ring ?? null, proposal: held?.proposal ?? null, writing: held?.writing ?? [], marked: Boolean(held && held.marks.find().length > 0) };
  },
  /** Where the first mark is, for "Review". */
  first: (state: EditorState): number | null => key.getState(state)?.marks.find().reduce<number | null>((low, mark) => (low === null || mark.from < low ? mark.from : low), null) ?? null,
};
