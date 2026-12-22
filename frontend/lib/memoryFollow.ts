import { motionIsReduced, motionScale } from "./motion";

/**
 * A `:::memory` drawing in the reader's hands: pointing at a field lights it up in every layout and says where it sits in
 * each, and the last layout can show its fields moving over from the first. The table under it says the same in words.
 */

const MOVE_MS = 620;
/** Long enough that a reader follows one field at a time; a struct of many fields shares out the longest wait. */
const STAGGER_MS = 420;
const LONGEST_WAIT_MS = 1600;

const cellsOf = (block: Element, field?: string) =>
  [...block.querySelectorAll<HTMLElement>(field === undefined ? ".mem-cell[data-field]" : `.mem-cell[data-field="${CSS.escape(field)}"]`)];

/** Moves the last layout's fields from where the first layout has them to where they belong. */
export function playMove(figure: HTMLElement) {
  const blocks = figure.querySelectorAll<HTMLElement>(".mem-block");
  if (blocks.length < 2 || motionIsReduced()) return;
  const scale = motionScale();
  const seen = new Set<string>();
  const last = blocks[blocks.length - 1];
  const stagger = Math.min(STAGGER_MS, LONGEST_WAIT_MS / new Set(cellsOf(last).map((cell) => cell.dataset.field)).size);
  cellsOf(last).forEach((cell) => {
    const field = cell.dataset.field!;
    const from = cellsOf(blocks[0], field)[0];
    if (!from || seen.has(field)) return;
    // A second press mid-move measures where the field belongs, not where it happens to be.
    cell.getAnimations().forEach((animation) => animation.cancel());
    const [a, b] = [from.getBoundingClientRect(), cell.getBoundingClientRect()];
    cell.animate([{ translate: `${a.left - b.left}px ${a.top - b.top}px`, zIndex: 1 }, { translate: "0 0", zIndex: 1 }], {
      duration: MOVE_MS * scale,
      delay: seen.size * stagger * scale,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "backwards",
    });
    seen.add(field);
  });
}

/** The same struct laid out more than once, which is the only case where fields have somewhere to move from. */
export const canMove = (figure: HTMLElement) => figure.querySelector(".mem-change") !== null;

function attach(figure: HTMLElement): () => void {
  const blocks = [...figure.querySelectorAll<HTMLElement>(".mem-block")];
  const notes = blocks.map((block) => block.querySelector<HTMLElement>(".mem-note")!);
  const written = notes.map((note) => note.textContent ?? "");
  let held: string | null = null;

  function follow(field: string | null) {
    // A shorter note could take one line where two stood, and everything below would jump.
    const heads = blocks.map((block) => block.querySelector<HTMLElement>(".mem-head")!);
    if (field === null) heads.forEach((head) => head.style.removeProperty("min-block-size"));
    else if (!figure.hasAttribute("data-following")) heads.forEach((head) => head.style.setProperty("min-block-size", `${head.getBoundingClientRect().height}px`));
    figure.toggleAttribute("data-following", field !== null);
    blocks.forEach((block, i) => {
      const mine = field === null ? [] : cellsOf(block, field);
      block.querySelectorAll(".mem-cell.on").forEach((cell) => cell.classList.remove("on"));
      mine.forEach((cell) => cell.classList.add("on"));
      notes[i].textContent = mine[0]?.dataset.at ?? written[i];
    });
  }

  const fieldAt = (e: Event) => (e.target as Element).closest<HTMLElement>(".mem-cell[data-field]")?.dataset.field ?? null;
  const onOver = (e: PointerEvent) => {
    if (e.pointerType === "mouse") follow(fieldAt(e) ?? held);
  };
  const onLeave = () => follow(held);
  const onClick = (e: MouseEvent) => {
    const field = fieldAt(e);
    if (field === null) return;
    held = field === held ? null : field;
    follow(held);
  };
  figure.addEventListener("pointerover", onOver);
  figure.addEventListener("pointerleave", onLeave);
  figure.addEventListener("click", onClick);

  let replay: HTMLButtonElement | null = null;
  if (canMove(figure) && !motionIsReduced()) {
    replay = document.createElement("button");
    replay.type = "button";
    replay.className = "k-btn xs mem-replay";
    replay.textContent = "Watch the fields move";
    replay.addEventListener("click", () => playMove(figure));
    figure.querySelector(".mem-change")!.append(replay);
  }

  return () => {
    figure.removeEventListener("pointerover", onOver);
    figure.removeEventListener("pointerleave", onLeave);
    figure.removeEventListener("click", onClick);
    follow(null);
    replay?.remove();
  };
}

export function attachMemoryFollow(root: HTMLElement): () => void {
  const stops = [...root.querySelectorAll<HTMLElement>("figure.memory")].map(attach);
  return () => stops.forEach((stop) => stop());
}
