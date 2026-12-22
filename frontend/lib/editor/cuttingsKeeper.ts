/**
 * Keeps what leaves a draft (EditorRoom board, section 3): compares the document each time the author pauses, holds on to the
 * paragraphs and blocks that are gone, and lets go of them once their words are back, however they came back.
 */

import type { Node } from "@tiptap/pm/model";
import type { CuttingBody, CuttingItem } from "../admin/types";
import { countWords, cutBetween, droppedSentences, MIN_CUT_WORDS, onPage, placeUnder, previewOf, sameBlocks, type Cut } from "./cuttings";

export type Cutting = Cut & {
  id: string;
  /** What cut it, when that was not the author: "Cut to 1,500". */
  origin: string | null;
  /** Unix milliseconds. */
  cutAt: number;
  preview: string;
  words: number;
};

/** `gone`: its words are off the page, so it is on the list. `deleted`: the author does not want it back. */
type Held = Cutting & { gone: boolean; deleted: boolean };

export type Outlet = {
  markdownOf: (blocks: Node[]) => string;
  /** Stores a cutting, or takes it away with `null`. */
  store: (id: string, body: CuttingBody | null) => void;
  changed: (cuttings: Cutting[]) => void;
};

const cuttingOf = (id: string, cut: Cut, origin: string | null, cutAt: number): Held => ({ ...cut, id, origin, cutAt, preview: previewOf(cut.blocks), words: countWords(cut.blocks), gone: false, deleted: false });

export class CuttingsKeeper {
  private held: Held[] = [];
  /** Sentences a waiting acceptance is about to drop, with where in the text they stand. */
  private dropping: { at: number; cutting: Held } | null = null;

  constructor(
    private baseline: Node,
    private readonly outlet: Outlet,
  ) {}

  get list(): Cutting[] {
    return this.held.filter((one) => one.gone).sort((a, b) => b.cutAt - a.cutAt);
  }

  /** Takes in what an earlier visit kept. One whose words are on the page after all is let go. */
  load(items: CuttingItem[], parse: (markdown: string) => Node[]) {
    const known = new Set(this.held.map((one) => one.id));
    const loaded = items.filter((item) => !known.has(item.id)).map((item) => ({ ...cuttingOf(item.id, { blocks: parse(item.markdown), section: item.section, after: item.after }, item.origin, Date.parse(item.cut_at)), gone: true }));
    this.held.push(...loaded.filter((one) => one.blocks.length > 0));
    this.reconcile(this.baseline);
    this.outlet.changed(this.list);
  }

  /** The author paused with `now` on the page: whatever left since the last pause is kept. `page` is the document from here on, when undo or a replaced text already moved past `now`. */
  settle(now: Node, page: Node = now) {
    if (!this.baseline.eq(now)) {
      const at = Date.now();
      // What was cut together keeps its order in a list that shows the newest first.
      cutBetween(this.baseline, now).forEach((cut, index) => this.hold(cuttingOf(crypto.randomUUID(), cut, null, at - index)));
    } else if (page === now) return;
    this.rebase(page);
  }

  /** The assistant's shorter text is about to take the place of the words from `from` to `to`; sentences it drops are kept as `origin`. */
  aboutToDrop(doc: Node, { from, to, text, origin }: { from: number; to: number; text: string; origin: string }) {
    const $from = doc.resolve(from);
    const content = $from.parent.content.cut(from - $from.start(), to - $from.start());
    const paragraph = doc.type.schema.nodes.paragraph;
    const blocks = droppedSentences(content, text).map((part) => paragraph.create(null, content.cut(part.from, part.to)));
    if (countWords(blocks) < MIN_CUT_WORDS) return;
    this.dropping = { at: from, cutting: cuttingOf(crypto.randomUUID(), { blocks, section: "", after: "" }, origin, Date.now()) };
  }

  /** The page changed in a way that is not a cut by the author: nothing new is kept, but what came back is let go. */
  rebase(page: Node) {
    this.baseline = page;
    if (this.dropping) {
      const { at, cutting } = this.dropping;
      const until = page.resolve(Math.min(at, page.content.size)).index(0);
      const above = Array.from({ length: Math.min(until + 1, page.childCount) }, (_, index) => page.child(index));
      this.hold({ ...cutting, ...placeUnder(above) });
      this.dropping = null;
    }
    if (this.reconcile(page)) this.outlet.changed(this.list);
  }

  /** Takes a cutting off the list for good, or brings it back. */
  setDeleted(id: string, deleted: boolean) {
    const found = this.held.find((one) => one.id === id);
    if (!found) return;
    found.deleted = deleted;
    if (this.reconcile(this.baseline)) this.outlet.changed(this.list);
  }

  /** Everything on the list, sent again: a document gets its address only with its first save. */
  storeAll() {
    for (const one of this.held) if (one.gone) this.outlet.store(one.id, this.bodyOf(one));
  }

  /** Words cut a second time are one cutting, with its latest place: the one that was let go when they came back is forgotten. */
  private hold(cutting: Held) {
    const twin = (one: Held) => sameBlocks(one.blocks, cutting.blocks);
    if (this.held.some((one) => one.gone && twin(one))) return;
    this.held = [...this.held.filter((one) => !twin(one)), cutting];
  }

  private bodyOf({ blocks, section, after, origin }: Held): CuttingBody {
    return { markdown: this.outlet.markdownOf(blocks), section, after, origin };
  }

  /** Brings the list in line with the page; says whether it changed. */
  private reconcile(page: Node): boolean {
    const isBack = onPage(page);
    let changed = false;
    for (const one of this.held) {
      const gone = !one.deleted && !isBack(one.blocks);
      if (gone === one.gone) continue;
      one.gone = gone;
      changed = true;
      this.outlet.store(one.id, gone ? this.bodyOf(one) : null);
    }
    return changed;
  }
}
