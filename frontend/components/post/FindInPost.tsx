"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motionIsReduced } from "../../lib/motion";
import { oncePageSettled } from "../../lib/pageSettled";
import { findInText, findTerms } from "../../lib/search/findInText";
import CloseIcon from "../ui/CloseIcon";
import LineIcon from "@/components/ui/LineIcon";

/** How far under the sticky header a match is scrolled to. */
const SCROLL_CLEARANCE = 150;

/** Every match of `terms` in the article's text, as ranges the browser can paint without touching the DOM. */
function rangesIn(root: HTMLElement, terms: string[]): Range[] {
  const ranges: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const [start, end] of findInText(node.textContent ?? "", terms)) {
      const range = new Range();
      range.setStart(node, start);
      range.setEnd(node, end);
      ranges.push(range);
    }
  }
  return ranges;
}

function FindBar({ query }: { query: string }) {
  const [matches, setMatches] = useState<Range[]>([]);
  const [current, setCurrent] = useState(0);
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    const article = document.getElementById("reading-target");
    if (!article) return;
    // The words are marked and scrolled to after the post has glided in: both measure the whole of it.
    return oncePageSettled(() => {
      setMatches(rangesIn(article, findTerms(query)));
      setCurrent(0);
      setCleared(false);
    });
  }, [query]);

  useEffect(() => {
    if (cleared || matches.length === 0 || !("highlights" in CSS)) return;
    CSS.highlights.set("find-hit", new Highlight(...matches));
    CSS.highlights.set("find-current", new Highlight(matches[current]));
    window.scrollTo({
      top: window.scrollY + matches[current].getBoundingClientRect().top - SCROLL_CLEARANCE,
      behavior: motionIsReduced() ? "auto" : "smooth",
    });
    return () => {
      CSS.highlights.delete("find-hit");
      CSS.highlights.delete("find-current");
    };
  }, [matches, current, cleared]);

  if (cleared || matches.length === 0) return null;

  const step = (by: number) => setCurrent((index) => (index + by + matches.length) % matches.length);
  const clear = () => {
    setCleared(true);
    const url = new URL(window.location.href);
    url.searchParams.delete("hl");
    window.history.replaceState(null, "", url);
  };

  return (
    <div
      className="find-pill"
      role="search"
      aria-label="Find in this post"
      onKeyDown={(event) => {
        if (event.key === "Escape") clear();
        if (event.key === "Enter") step(event.shiftKey ? -1 : 1);
      }}
    >
      <LineIcon name="search" size={14} />
      <span className="q">{query}</span>
      <span className="n" aria-live="polite">
        {current + 1} of {matches.length}
      </span>
      <button type="button" aria-label="Previous match" onClick={() => step(-1)}>
        <LineIcon name="up" size={14} />
      </button>
      <button type="button" aria-label="Next match" onClick={() => step(1)}>
        <LineIcon name="down" size={14} />
      </button>
      <button type="button" aria-label="Clear highlights" onClick={clear}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

/** The search that brought the reader here (`?hl=`), marked in the article with next and previous. */
export function FindInPost() {
  return (
    <Suspense fallback={null}>
      <FromAddress />
    </Suspense>
  );
}

function FromAddress() {
  const query = useSearchParams().get("hl")?.trim();
  return query ? <FindBar query={query} /> : null;
}
