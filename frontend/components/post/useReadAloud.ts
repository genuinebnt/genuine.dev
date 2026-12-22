"use client";

import { useCallback, useRef } from "react";
import { motionIsReduced } from "../../lib/motion";
import { CODE_BLOCK_SPOKEN, INLINE_CODE_SPOKEN, tidySpeech } from "../../lib/readAloud";
import { passageOf, useSpeech, type Passage, type ReadAloud } from "./useSpeech";

/** Outermost blocks only: a `p` inside an `li` is spoken with its `li`. */
const SPOKEN_BLOCKS = "p, li, h2, h3, h4, pre, figcaption";
/** Marks and chrome a voice should never read. */
const SILENT = "sup.footnote-ref, .sidenote, .footnote-backref, button, .cb-cp";
/** Notes listed under the article are skipped; the marks pointing at them are silent too. */
const NOTES_SECTION = ".footnotes";
const SAYING_CLASS = "ls-say";

type Spoken = Passage & { element: HTMLElement };

function spokenBlocks(root: HTMLElement): Spoken[] {
  const blocks: Spoken[] = [];
  for (const element of root.querySelectorAll<HTMLElement>(SPOKEN_BLOCKS)) {
    if (element.parentElement?.closest(SPOKEN_BLOCKS) || element.closest(NOTES_SECTION)) continue;
    let text: string;
    if (element.tagName === "PRE") {
      text = CODE_BLOCK_SPOKEN;
    } else {
      const copy = element.cloneNode(true) as HTMLElement;
      copy.querySelectorAll(SILENT).forEach((node) => node.remove());
      copy.querySelectorAll("code").forEach((node) => node.replaceWith(INLINE_CODE_SPOKEN));
      text = tidySpeech(copy.textContent ?? "");
    }
    if (text) blocks.push({ element, ...passageOf(text) });
  }
  return blocks;
}

function keepInView(element: HTMLElement) {
  const { top, bottom } = element.getBoundingClientRect();
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  if (top > header + 24 && bottom < window.innerHeight - 96) return;
  element.scrollIntoView({ block: "center", behavior: motionIsReduced() ? "auto" : "smooth" });
}

/** Reads the article (`.px-body`) aloud one paragraph at a time, tinting the one being read. */
export function useReadAloud(): ReadAloud {
  const blocks = useRef<Spoken[]>([]);
  const collect = useCallback(() => {
    const root = document.querySelector<HTMLElement>(".px-body");
    if (!root) return null;
    blocks.current = spokenBlocks(root);
    return { passages: blocks.current };
  }, []);
  const show = useCallback((at: number | null) => {
    document.querySelectorAll(`.${SAYING_CLASS}`).forEach((el) => el.classList.remove(SAYING_CLASS));
    const element = at === null ? null : blocks.current[at]?.element;
    if (!element) return;
    element.classList.add(SAYING_CLASS);
    keepInView(element);
  }, []);
  return useSpeech({ collect, show });
}
