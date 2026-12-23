import { cleanWord, type Cards, type Word } from "./cardWords";

/** A block's cards as the site draws them, with each word in an element of its own that can be typed in. */
export type CardDrawing = {
  nodes: ChildNode[];
  cards: HTMLElement[];
  words: HTMLElement[][];
  /** What each word is drawn as; the element itself can show something else while it is typed in. */
  drawn: string[][];
  /** Everything but the words: two drawings with the same frame differ in words only. */
  frame: string;
};

export type WordPlace = { card: number; index: number };

export const withArticle = (noun: string) => `${/^[aeiou]/.test(noun) ? "an" : "a"} ${noun}`;

export const wordPlace = (element: HTMLElement): WordPlace => {
  const [card, index] = (element.dataset.word ?? "").split(":").map(Number);
  return { card, index };
};

/** Drawn text without the line breaks and indents of its HTML, which an element typed in would show. */
function tidySpaces(root: Node) {
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode as Text;
    text.data = text.data.replace(/\s+/g, " ");
  }
}

/** Puts the word's drawn text in an element of its own, or returns `null` when it is not where it should be. */
function wrapWord(card: HTMLElement, word: Word): HTMLElement | null {
  const typed = document.createElement("span");
  if (!word.at) {
    const first = card.firstElementChild;
    while (first?.nextSibling) typed.append(first.nextSibling);
    card.append(typed);
    return first && typed;
  }
  let holder = card.querySelectorAll<HTMLElement>(word.at)[word.nth];
  if (!holder && word.within && !word.text) {
    holder = document.createElement("p");
    holder.className = /^\.[\w-]+$/.exec(word.at)?.[0].slice(1) ?? "";
    holder.dataset.made = "";
    card.querySelector(word.within)?.append(holder);
  }
  if (!holder) return null;
  typed.append(...holder.childNodes);
  holder.append(typed);
  return typed;
}

/** `null` when what is drawn does not match what was read, so no word could be put back in the wrong place. */
export function drawCards(html: string, block: Cards): CardDrawing | null {
  const { kind } = block;
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  const list = root.querySelector<HTMLElement>(kind.list);
  const cards = list ? [...list.querySelectorAll<HTMLElement>(kind.item)] : [];
  if (!list || cards.length !== block.cards.length) return null;

  const words: HTMLElement[][] = [];
  for (const [at, card] of cards.entries()) {
    card.dataset.card = String(at);
    const found = block.cards[at].words.map((word) => wrapWord(card, word));
    if (!found.every((typed) => typed !== null)) return null;
    words.push(found);
  }
  for (const [card, typed] of words.entries()) {
    for (const [index, element] of typed.entries()) {
      const { label } = block.cards[card].words[index];
      tidySpaces(element);
      if (!cleanWord(element.textContent)) element.replaceChildren();
      else element.innerHTML = element.innerHTML.trim();
      element.dataset.word = `${card}:${index}`;
      element.dataset.hint = label;
      element.setAttribute("contenteditable", "plaintext-only");
      element.setAttribute("role", "textbox");
      element.setAttribute("aria-label", `${label}, ${kind.noun} ${card + 1}`);
    }
  }
  for (const details of root.querySelectorAll("details")) details.open = true;

  const add = document.createElement("button");
  add.type = "button";
  add.className = "cw-add";
  add.textContent = `+ Add ${withArticle(kind.noun)}`;
  // A table can hold only rows, so its button stands under it.
  if (list instanceof HTMLTableElement) list.parentElement?.after(add);
  else list.append(add);

  const drawn = words.map((typed) => typed.map((element) => element.innerHTML));
  const frame = root.cloneNode(true) as DocumentFragment;
  for (const typed of frame.querySelectorAll("[data-word]")) typed.replaceChildren();
  const holder = document.createElement("div");
  holder.append(frame);
  return { nodes: [...root.childNodes], cards, words, drawn, frame: holder.innerHTML };
}
