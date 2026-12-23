import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Decoration, type DecorationSet, type EditorView } from "@tiptap/pm/view";
import { findWords, type BlockWords } from "../../../lib/editor/blockProse";

/** An issue in the words of a `:::` block that the editor draws as the site does. */
export type BlockIssue = BlockWords & { message: string; fix: string | null; rule: string; kind: string; ignoreKey: string };

const HIGHLIGHTS = { spelling: "grammar-spelling", other: "grammar-issue" };

/** Drawn from code, a formula or a picture: never read as sentences, so their words must not be counted either. */
const NOT_READ = "pre, code, svg, .katex, style, script";

/**
 * Marks issues on the words of a drawn block. React and the reader's own scripts own that DOM, so nothing may be added to it:
 * the browser paints ranges of it instead (CSS Custom Highlight API). Each issue is kept as a decoration of its block, which
 * follows the block when the text around it moves.
 */
export function blockMarks() {
  const supported = typeof CSS !== "undefined" && "highlights" in CSS;

  return {
    supported,

    decoration(doc: ProseMirrorNode, issue: BlockIssue): Decoration {
      return Decoration.node(issue.pos, issue.pos + (doc.nodeAt(issue.pos)?.nodeSize ?? 1), {}, { issue });
    },

    /** Keeps the marks of `view` painted; `onPress` gets the issue whose words are pressed and where they are. */
    draw(view: EditorView, decorations: () => DecorationSet | undefined, onPress: (rect: DOMRect, issue: BlockIssue) => void) {
      let painted: { issue: BlockIssue; range: Range }[] = [];
      let frame = 0;

      const paint = () => {
        frame = 0;
        redrawn.disconnect();
        painted = [];
        for (const { from, spec } of decorations()?.find(undefined, undefined, (spec) => "issue" in spec) ?? []) {
          const issue: BlockIssue = { ...spec.issue, pos: from };
          const block = view.nodeDOM(from);
          const source = view.state.doc.nodeAt(from)?.attrs.source as string | undefined;
          // The block has changed since it was checked; the next check is on its way.
          if (!(block instanceof HTMLElement) || source?.slice(issue.from, issue.to) !== issue.words) continue;
          redrawn.observe(block, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class", "open"] });
          const range = rangeOf(block, issue);
          if (!range) continue;
          const cover = coverOf(range);
          painted.push(cover ? { issue: { ...issue, message: `Inside, “${issue.words}”: ${issue.message}` }, range: cover } : { issue, range });
        }
        const [spelling, other] = [painted.filter(({ issue }) => issue.kind === "spelling"), painted.filter(({ issue }) => issue.kind !== "spelling")];
        CSS.highlights.set(HIGHLIGHTS.spelling, new Highlight(...spelling.map(({ range }) => range)));
        CSS.highlights.set(HIGHLIGHTS.other, new Highlight(...other.map(({ range }) => range)));
      };
      const update = () => {
        if (supported && !frame) frame = requestAnimationFrame(paint);
      };
      // A block is drawn again when it is selected, typed in or stepped through, which leaves the old ranges empty.
      const redrawn = new MutationObserver(update);

      const press = ({ clientX, clientY }: MouseEvent) => {
        for (const { issue, range } of painted) {
          // The steps of a drawing lie over each other, all but one of them unseen.
          if (!range.startContainer.parentElement?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          const rect = [...range.getClientRects()].find((line) => clientX >= line.left && clientX <= line.right && clientY >= line.top && clientY <= line.bottom);
          if (rect) return onPress(rect, issue);
        }
      };
      view.dom.addEventListener("click", press);

      return {
        update,
        stop() {
          cancelAnimationFrame(frame);
          redrawn.disconnect();
          view.dom.removeEventListener("click", press);
          if (supported) for (const name of Object.values(HIGHLIGHTS)) CSS.highlights.delete(name);
        },
      };
    },
  };
}

/**
 * What stands in for words that are folded away, in a closed `:::details` or behind another tab: the label that opens them,
 * so that no issue is counted without a mark to press. `null` when the words are in sight.
 */
function coverOf(words: Range): Range | null {
  let element = words.startContainer.parentElement;
  let cover: Element | null = null;
  while (element && !element.checkVisibility()) {
    const fold: Element | null = element.closest("details:not([open]), .tab-panel:not(.active)");
    if (!fold) return null;
    const label = fold.matches("details")
      ? fold.querySelector(".phase-title, summary")
      : [...(fold.closest(".tabs-wrap")?.querySelectorAll(":scope > .tabs > .tab") ?? [])].find((tab) => tab.textContent === fold.getAttribute("aria-label"));
    // A fold that itself sits in a closed one is followed outwards.
    if (!label || label === cover) return null;
    cover = label;
    element = label.checkVisibility() ? null : (fold.parentElement ?? null);
  }
  if (!cover) return null;
  const range = document.createRange();
  range.selectNodeContents(cover);
  return range;
}

/** The issue's words where the block shows them, or `null` when it does not (a setting, a caption that is left out). */
function rangeOf(block: HTMLElement, { words, nth }: BlockIssue): Range | null {
  let text = "";
  const nodes: { node: Text; from: number }[] = [];
  let line: Element | null = null;
  for (const root of block.querySelectorAll(".nv-render")) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (node) => (node.parentElement?.closest(NOT_READ) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    while (walker.nextNode()) {
      const node = walker.currentNode as Text;
      const around = lineOf(node);
      // The words of two table cells or two cards are not one word.
      if (around !== line) text += "\n";
      line = around;
      nodes.push({ node, from: text.length });
      text += node.data;
    }
  }
  const found = findWords(text, words);
  const place = found[nth] ?? found.at(-1);
  if (!place) return null;
  const at = (offset: number) => nodes.findLast(({ from }) => from <= offset);
  const [first, last] = [at(place.from), at(place.to - 1)];
  if (!first || !last) return null;
  const range = document.createRange();
  range.setStart(first.node, place.from - first.from);
  range.setEnd(last.node, place.to - last.from);
  return range;
}

function lineOf(node: Text): Element | null {
  let element = node.parentElement;
  while (element && getComputedStyle(element).display === "inline") element = element.parentElement;
  return element;
}
