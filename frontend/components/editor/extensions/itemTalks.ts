import { Extension, type Editor } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { NodeSelection, Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { AskedPart } from "../../../lib/editor/askBlock";
import { loadedRenderer } from "../../../lib/editor/renderWasm";
import { edited, inPost, isReady, isWriting, newTalk, type StoredTalk, type Talk } from "../../../lib/editor/talk";
import type { Task } from "../talk/task";

/**
 * Where the items of the draft are that were asked about, and which of them has its box open (board AskOnItem.html). An item is one or
 * more whole blocks, or the place where something is to be added. It is followed through every edit, and found again after an undo or a
 * move, because its versions are worth more than its position.
 */

export type Item = {
  id: string;
  from: number;
  to: number;
  /** Its blocks as they were last seen; empty for a place where something is to be added. */
  blocks: readonly Node[];
  /** What those blocks read in Markdown. */
  now: string;
  talk: Talk;
  /** What is being done while an answer is written. */
  step?: string;
  /** Whether it is about something to be added. */
  adds: boolean;
  /** It is not in the draft just now. An undo can bring it back. */
  gone: boolean;
};

/** The box that is open: about all of the item, one part of it or some of its words. */
export type Open = {
  id: string;
  part: AskedPart | null;
  /** The selected words, when they were not the whole item. */
  words: string | null;
  /** A quick action that still wants a line from the author. */
  wants: Wanted | null;
  /** The version that stands beside the one looked at. */
  beside: number | null;
};
export type Wanted = { label: string; placeholder: string; task: (line: string) => Task; /** What the field starts with. */ line?: string };

type Talks = { items: readonly Item[]; open: Open | null };
type Change = (talks: Talks, doc: Node) => Talks;

type Options = {
  /** The Markdown of `from` to `to`, in the one form every version is compared in. */
  read: (doc: Node, from: number, to: number) => string;
};

export const readBlocks: Options["read"] = (doc, from, to) => (to > from ? loadedRenderer().serialize(doc.cut(from, to)).trim() : "");

const key = new PluginKey<Talks>("itemTalks");
const NONE: Talks = { items: [], open: null };

export const itemTalks = (state: EditorState): Talks => key.getState(state) ?? NONE;
export const openTalk = (state: EditorState): Open | null => itemTalks(state).open;
export const talkOf = (state: EditorState, id: string): Item | undefined => itemTalks(state).items.find((item) => item.id === id);
/** The item whose box is open at the block that starts at `pos`. */
export function openAt(state: EditorState, pos: number | undefined): (Open & { item: Item }) | null {
  const { items, open } = itemTalks(state);
  const item = open && items.find(({ id }) => id === open.id);
  return open && item && !item.gone && pos !== undefined && pos >= item.from && pos < item.to ? { ...open, item } : null;
}

const change = (editor: Editor, by: Change) => {
  if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(key, by).setMeta("addToHistory", false));
};

const rangeOf = (doc: Node, first: number, count: number): { from: number; to: number } => {
  let from = 0;
  for (let index = 0; index < first; index += 1) from += doc.child(index).nodeSize;
  let to = from;
  for (let index = first; index < first + count; index += 1) to += doc.child(index).nodeSize;
  return { from, to };
};
const blocksIn = (doc: Node, first: number, count: number): Node[] => Array.from({ length: count }, (_, index) => doc.child(first + index));

/** Where `blocks` stand in the draft one after another, as near to the block number `near` as they do. */
export function placeOf(doc: Node, blocks: readonly Node[], near: number): { from: number; to: number } | null {
  if (blocks.length === 0) return null;
  const found: number[] = [];
  for (let index = 0; index + blocks.length <= doc.childCount; index += 1) {
    if (blocks.every((block, at) => block === doc.child(index + at) || block.eq(doc.child(index + at)))) found.push(index);
  }
  const best = found.toSorted((a, b) => Math.abs(a - near) - Math.abs(b - near))[0];
  return best === undefined ? null : rangeOf(doc, best, blocks.length);
}

const numberAt = (doc: Node, pos: number) => doc.resolve(Math.min(Math.max(pos, 0), doc.content.size)).index(0);

/** The item after an edit of the draft. */
function moved(item: Item, tr: Transaction, options: Options): Item {
  const { doc, mapping } = tr;
  const at = (place: { from: number; to: number }): Item => {
    const first = numberAt(doc, place.from);
    const blocks = blocksIn(doc, first, place.to > place.from ? numberAt(doc, place.to - 1) + 1 - first : 0);
    if (!item.gone && blocks.length === item.blocks.length && blocks.every((block, index) => block === item.blocks[index])) return { ...item, ...place };
    const now = options.read(doc, place.from, place.to);
    return { ...item, ...place, blocks, now, gone: false, talk: edited(item.talk, item.now, now) };
  };
  const away = (pos: number): Item => {
    const back = placeOf(doc, item.blocks, numberAt(doc, pos));
    if (back) return at(back);
    return item.adds ? { ...item, from: pos, to: pos, now: "", talk: item.talk } : { ...item, from: pos, to: pos, gone: true };
  };

  if (item.gone || item.from === item.to) return away(mapping.map(item.from, -1));
  let from = mapping.map(item.from, 1);
  let to = mapping.map(item.to, -1);
  if (from >= to) {
    // All of it was taken out. What came in its place is the item now, unless more than the item went.
    const [start, end] = [mapping.mapResult(item.from, -1), mapping.mapResult(item.to, 1)];
    if (start.pos >= end.pos || start.deletedBefore || end.deletedAfter || doc.resolve(start.pos).depth > 0 || doc.resolve(end.pos).depth > 0) return away(start.pos);
    return at({ from: start.pos, to: end.pos });
  }
  let first = numberAt(doc, from);
  const last = numberAt(doc, to - 1);
  let count = last - first + 1;
  if (count > item.blocks.length) {
    // Enter inside an item starts a block of its own, before or after it.
    if (doc.child(first).content.size === 0) first += 1;
    count = Math.min(item.blocks.length, last - first + 1);
  }
  ({ from, to } = rangeOf(doc, first, count));
  return at({ from, to });
}

/** Whether an item says something under itself while its box is closed. */
const showsMark = (item: Item) => isWriting(item.talk) || isReady(item.talk);
/** Whether the item's own place shows something else than the post has. */
export const isAway = (item: Item, open: Open): boolean => open.beside !== null || (item.talk.at !== inPost(item.talk, item.now) && !item.adds);

function slot(id: string, isOpen: boolean): HTMLElement {
  const element = document.createElement("div");
  element.className = isOpen ? "it-slot on" : "it-slot";
  element.dataset.talk = id;
  return element;
}

function decorations(state: EditorState): DecorationSet {
  const { items, open } = itemTalks(state);
  const all: Decoration[] = [];
  for (const item of items) {
    if (item.gone) continue;
    const isOpen = open?.id === item.id;
    if (!isOpen && !showsMark(item)) continue;
    all.push(Decoration.widget(item.to, () => slot(item.id, isOpen), { key: `talk-${item.id}-${isOpen}`, side: 1, stopEvent: () => true, ignoreSelection: true }));
    if (!isOpen) continue;
    const name = isAway(item, open) ? "it-item it-away" : "it-item";
    let from = item.from;
    for (const block of item.blocks) {
      all.push(Decoration.node(from, from + block.nodeSize, { class: name }));
      from += block.nodeSize;
    }
  }
  return DecorationSet.create(state.doc, all);
}

export const ItemTalks = Extension.create<Options>({
  name: "itemTalks",
  addOptions: () => ({ read: readBlocks }),
  addProseMirrorPlugins() {
    const { options } = this;
    return [
      new Plugin<Talks>({
        key,
        state: {
          init: () => NONE,
          apply(tr, talks, _old, next) {
            let now = talks;
            if (tr.docChanged && now.items.length > 0) now = { ...now, items: now.items.map((item) => moved(item, tr, options)) };
            const by = tr.getMeta(key) as Change | undefined;
            if (by) now = by(now, next.doc);
            const { open } = now;
            const item = open && now.items.find(({ id }) => id === open.id);
            if (!open) return now;
            if (!item || item.gone) return { ...now, open: null };
            // A box nobody asked anything in goes with the cursor.
            const left = tr.selectionSet && (next.selection.to < item.from || next.selection.from > item.to);
            return left && !by && item.talk.turns.length === 0 ? { items: now.items.filter((one) => one !== item), open: null } : now;
          },
        },
        props: { decorations },
      }),
    ];
  },
});

/** Opens the box under the blocks from `from` to `to`, or at the point where something is to be added. Returns the item's id. */
export function openItem(editor: Editor, place: { from: number; to: number }, about: Partial<Omit<Open, "id">> = {}, read: Options["read"] = readBlocks): string {
  const { items } = itemTalks(editor.state);
  const { doc } = editor.state;
  const known = items.find((item) => !item.gone && item.from === place.from && item.to === place.to && (place.to > place.from || item.talk.turns.length === 0));
  const id = known?.id ?? crypto.randomUUID();
  const open: Open = { id, part: null, words: null, wants: null, beside: null, ...about };
  change(editor, (talks) => {
    const items = withoutEmpty(talks, id);
    if (known) return { items, open };
    const first = numberAt(doc, place.from);
    const blocks = blocksIn(doc, first, place.to > place.from ? numberAt(doc, place.to - 1) + 1 - first : 0);
    const now = read(doc, place.from, place.to);
    return { items: [...items, { id, ...place, blocks, now, talk: newTalk(now), adds: blocks.length === 0, gone: false }], open };
  });
  return id;
}

/** Opens the box under the one block that starts at `pos`, which is selected unless the cursor is already in it. */
export function openBlock(editor: Editor, pos: number, about: Partial<Omit<Open, "id">> = {}): boolean {
  const { doc, selection } = editor.state;
  const block = doc.nodeAt(pos);
  if (!block || doc.resolve(pos).depth > 0) return false;
  const to = pos + block.nodeSize;
  if (selection.from < pos || selection.to > to) editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(doc, pos)));
  openItem(editor, { from: pos, to }, about);
  return true;
}

const withoutEmpty = ({ items }: Talks, kept?: string) => items.filter((item) => item.id === kept || item.talk.turns.length > 0);

export const reopen = (editor: Editor, id: string) => change(editor, (talks) => ({ items: withoutEmpty(talks, id), open: { id, part: null, words: null, wants: null, beside: null } }));
export const closeItem = (editor: Editor) => change(editor, (talks) => ({ items: withoutEmpty(talks), open: null }));
export const setOpen = (editor: Editor, next: Partial<Omit<Open, "id">>) => change(editor, (talks) => (talks.open ? { ...talks, open: { ...talks.open, ...next } } : talks));
export const forget = (editor: Editor, id: string) => change(editor, ({ items, open }) => ({ items: items.filter((item) => item.id !== id), open: open?.id === id ? null : open }));

const setItem = (editor: Editor, id: string, next: (item: Item) => Item) => change(editor, (talks) => ({ ...talks, items: talks.items.map((item) => (item.id === id ? next(item) : item)) }));
export const setTalk = (editor: Editor, id: string, next: (talk: Talk) => Talk) => setItem(editor, id, (item) => ({ ...item, talk: next(item.talk), step: undefined }));
export const setStep = (editor: Editor, id: string, step: string) => setItem(editor, id, (item) => ({ ...item, step }));

/** Says where the version that was just put into the draft stands, for an item that had no place of its own. */
export function placeItem(editor: Editor, id: string, place: { from: number; to: number }, read: Options["read"] = readBlocks) {
  const { doc } = editor.state;
  const first = numberAt(doc, place.from);
  const blocks = blocksIn(doc, first, place.to > place.from ? numberAt(doc, place.to - 1) + 1 - first : 0);
  setItem(editor, id, (item) => ({ ...item, ...place, blocks, now: read(doc, place.from, place.to) }));
}

/** Puts back the talks that were stored with the post, each at the item it was about; one whose item is not there any more stays away. */
export function bringBack(editor: Editor, stored: { id: string; talk: StoredTalk }[], parse: (markdown: string) => Node[], read: Options["read"] = readBlocks) {
  const { doc } = editor.state;
  const items = stored.flatMap(({ id, talk: { talk, here, index, before, adds } }): Item[] => {
    const own = here ? placeOf(doc, parse(here), index) : null;
    if (own) {
      const first = numberAt(doc, own.from);
      return [{ id, ...own, blocks: blocksIn(doc, first, numberAt(doc, own.to - 1) + 1 - first), now: read(doc, own.from, own.to), talk, adds, gone: false }];
    }
    const above = adds && !here && before ? placeOf(doc, parse(before), index - 1) : null;
    return above ? [{ id, from: above.to, to: above.to, blocks: [], now: "", talk, adds, gone: false }] : [];
  });
  if (items.length > 0) change(editor, (talks) => ({ ...talks, items: [...talks.items, ...items.filter(({ id }) => !talks.items.some((item) => item.id === id))] }));
}

/** What finds the item again on another day. */
export function stored(doc: Node, item: Item): StoredTalk {
  const index = numberAt(doc, item.from);
  const above = index > 0 ? rangeOf(doc, index - 1, 1) : null;
  return { talk: item.talk, here: item.now, index, before: item.adds && above ? readBlocks(doc, above.from, above.to) : "", adds: item.adds };
}
