"use client";

import { useEffect, useState } from "react";
import { selectionInArticle } from "../post/highlightDom";

export type PickedPassage = { block: number; offset: number; quote: string };

/**
 * The last passage the reader selected in the article. It outlives the selection itself, which
 * the browser drops when focus moves into the panel, until `forget` or a new selection.
 */
export function useArticleSelection() {
  const [picked, setPicked] = useState<PickedPassage | null>(null);
  useEffect(() => {
    const onChange = () => {
      const root = document.querySelector<HTMLElement>(".px-body");
      const now = root && selectionInArticle(root);
      if (now) setPicked({ block: now.block, offset: now.offset, quote: now.quote });
    };
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, []);
  return { picked, forget: () => setPicked(null) };
}
