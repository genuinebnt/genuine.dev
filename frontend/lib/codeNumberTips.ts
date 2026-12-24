import { numbersIn } from "./codeNumbers";

/** The text node and the place in it where the character at `at` of `line` stands. */
function placeIn(line: Element, at: number): [Text, number] | null {
  const texts = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  let passed = 0;
  while (texts.nextNode()) {
    const text = texts.currentNode as Text;
    if (at <= passed + text.length) return [text, at - passed];
    passed += text.length;
  }
  return null;
}

/** Puts each number worth reading in an element of its own, which carries its value as a tooltip. */
function markNumbers(line: HTMLElement): void {
  // From the last to the first, so the places of the ones still to come stay right.
  for (const { start, end, value, note } of numbersIn(line.textContent ?? "").reverse()) {
    const from = placeIn(line, start + 1);
    const to = placeIn(line, end);
    if (!from || !to) continue;
    const range = document.createRange();
    range.setStart(from[0], from[1] - 1);
    range.setEnd(to[0], to[1]);
    const mark = document.createElement("span");
    mark.className = "code-n";
    mark.dataset.tip = note ? `${value}\n${note}` : value;
    mark.dataset.tipValue = "";
    mark.append(range.extractContents());
    range.insertNode(mark);
    // Taking whole words out of a line leaves the elements they stood in behind, empty.
    for (const left of [mark.previousElementSibling, mark.nextElementSibling]) if (left && !left.textContent && !left.childElementCount) left.remove();
  }
}

/** Shifts, hexadecimals and very long numbers in code say their plain value when they are pointed at. A line is looked through the first time a pointer is on its block. */
export function attachCodeNumbers(root: HTMLElement): () => void {
  const read = new WeakSet<Element>();
  const onPointer = (event: PointerEvent) => {
    const code = event.target instanceof Element ? event.target.closest("pre, .cp-code") : null;
    if (!code || read.has(code)) return;
    read.add(code);
    code.querySelectorAll<HTMLElement>(".ln > .tx").forEach(markNumbers);
  };
  root.addEventListener("pointerover", onPointer);
  return () => root.removeEventListener("pointerover", onPointer);
}
