"use client";

import { useEffect, useRef } from "react";
import type { Heading } from "../../lib/api";
import { timeLeft } from "../../lib/postOutline";
import { useScrollProgress } from "../../lib/useReadingPosition";
import { dropdownKey } from "../ui/menuKeyboard";
import { MenuDivider, MenuFace, MenuRow } from "../ui/MenuRow";

/** What the list opens in its own place. */
type ArticlePanel = "listen" | "highlights" | "companion" | "settings";

/** The list behind the article's three lines: ways through it, how it looks, and ways to take it along. A phone has these in its sheet. */
export function ArticleMenu({
  headings,
  readingMin,
  highlights,
  canListen,
  listening,
  canAsk,
  focused,
  epubFile,
  linkLabel,
  markdownLabel,
  from,
  onContents,
  onOpen,
  onFocus,
  onCopyLink,
  onCopyMarkdown,
  onPrint,
  onClose,
}: {
  headings: Heading[];
  readingMin?: number;
  highlights: number;
  canListen: boolean;
  listening: boolean;
  canAsk: boolean;
  focused: boolean;
  epubFile: string;
  /** The copy rows say how the copy went, so the list stays open under them. */
  linkLabel: string;
  markdownLabel: string;
  /** What the reader has just come back from: its row has the focus again. */
  from?: string | null;
  onContents: () => void;
  onOpen: (panel: ArticlePanel) => void;
  onFocus: () => void;
  onCopyLink: () => void;
  onCopyMarkdown: () => void;
  onPrint: () => void;
  onClose: () => void;
}) {
  const progress = useScrollProgress();
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef(from);
  useEffect(() => {
    const row = ref.current?.querySelector<HTMLElement>(`[data-opens="${opened.current}"]`) ?? ref.current?.querySelector<HTMLElement>("[role=menuitem]");
    row?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={ref} className="rdl-panel rdl-menu" role="menu" aria-label="This article" onKeyDown={(event) => dropdownKey(event, ref.current, onClose)}>
      {headings.length > 0 && (
        <MenuRow icon="contents" note={readingMin && timeLeft(readingMin, progress)} onClick={onContents}>
          Contents
        </MenuRow>
      )}
      {canListen && (
        <MenuRow icon="listen" note={listening ? "playing" : readingMin && `${readingMin} min`} data-opens="listen" onClick={() => onOpen("listen")}>
          Listen
        </MenuRow>
      )}
      <MenuRow icon="highlight" note={highlights || undefined} data-opens="highlights" onClick={() => onOpen("highlights")}>
        Highlights
      </MenuRow>
      <MenuRow icon="star" data-opens="companion" onClick={() => onOpen("companion")}>
        {canAsk ? "Ask about this article" : "Reading companion"}
      </MenuRow>
      <MenuDivider />
      <MenuRow icon="text" data-opens="settings" onClick={() => onOpen("settings")}>
        Text and page
      </MenuRow>
      <MenuRow icon="focus" keys="F" role="menuitemcheckbox" aria-checked={focused} onClick={onFocus}>
        Focus reading
      </MenuRow>
      <MenuDivider />
      <MenuRow icon="link" onClick={onCopyLink}>
        {linkLabel}
      </MenuRow>
      <MenuRow icon="markdown" onClick={onCopyMarkdown}>
        {markdownLabel}
      </MenuRow>
      <a className="k-mi" role="menuitem" href={epubFile} download onClick={onClose}>
        <MenuFace icon="book" note="EPUB">
          Save as a book
        </MenuFace>
      </a>
      <MenuRow icon="print" onClick={onPrint}>
        Print
      </MenuRow>
    </div>
  );
}
