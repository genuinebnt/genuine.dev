import { useEffect, type RefObject } from "react";
import { wordsOnlyIn } from "../../../lib/agent/ways";

const PAINT = "way-differs";
const BLOCK = "p,li,h1,h2,h3,h4,h5,h6,td,th,pre,blockquote,figcaption,div";

type Written = { text: string; nodes: { node: Node; from: number }[] };

/** The words drawn in `root`, with a break where one block ends and the next begins, and where each text node starts in them. */
function writtenIn(root: Element): Written {
  const nodes: Written["nodes"] = [];
  let text = "";
  let block: Element | null | undefined;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const within = node.parentElement?.closest(BLOCK);
    if (block !== undefined && within !== block) text += "\n";
    block = within;
    nodes.push({ node, from: text.length });
    text += node.textContent ?? "";
  }
  return { text, nodes };
}

function rangesOf({ nodes }: Written, stretches: [number, number][]): Range[] {
  return stretches.flatMap(([from, to]) =>
    nodes.flatMap(({ node, from: start }) => {
      const end = start + (node.textContent?.length ?? 0);
      if (end <= from || start >= to) return [];
      const range = new Range();
      range.setStart(node, Math.max(from, start) - start);
      range.setEnd(node, Math.min(to, end) - start);
      return [range];
    }),
  );
}

/**
 * Paints the words that stand in one of the two ways only, while `on`. The parts to compare carry the same `data-part` in both
 * `[data-side]` columns; a part the other side does not have stays plain, because all of it is new. The words are painted over
 * the drawn answers and the page is left as it is, so an answer drawn a moment later is only painted again.
 */
export function useDifferences(root: RefObject<HTMLElement | null>, on: boolean, shown: string) {
  useEffect(() => {
    const element = root.current;
    if (!on || !element || !("highlights" in CSS)) return;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const [left, right] = [...element.querySelectorAll("[data-side]")];
      if (!left || !right) return;
      const ranges = [...left.querySelectorAll("[data-part]")].flatMap((part) => {
        const twin = right.querySelector(`[data-part="${part.getAttribute("data-part")}"]`);
        if (!twin) return [];
        const [here, there] = [writtenIn(part), writtenIn(twin)];
        return [...rangesOf(here, wordsOnlyIn(here.text, there.text)), ...rangesOf(there, wordsOnlyIn(there.text, here.text))];
      });
      CSS.highlights.set(PAINT, new Highlight(...ranges));
    };
    const later = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const drawn = new MutationObserver(later);
    drawn.observe(element, { childList: true, subtree: true, characterData: true });
    later();
    return () => {
      cancelAnimationFrame(frame);
      drawn.disconnect();
      CSS.highlights.delete(PAINT);
    };
  }, [root, on, shown]);
}
