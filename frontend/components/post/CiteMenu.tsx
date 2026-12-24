"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CITE_ACTIONS, CITE_CHOICE_KEY, CITE_LABELS, citationText, parseCiteChoice, type CitationSource, type CiteAction } from "../../lib/citation";
import { copyText } from "../../lib/copyCheck";
import { copyPostMarkdown } from "../../lib/postMarkdown";
import CheckMark from "../ui/CheckMark";
import { dropdownKey } from "../ui/menuKeyboard";
import { MenuRow } from "../ui/MenuRow";
import type { MenuIconName } from "../ui/menuIcons";
import { useCopied } from "../ui/useCopied";
import { useFloatingMenu } from "../ui/useFloatingMenu";

/** Holds the longest action beside its note. */
const WIDTH = 292;
const CITE_ICONS: Record<CiteAction, MenuIconName> = { bibtex: "quote", apa: "quote", markdownLink: "link", postMarkdown: "markdown" };
/** The kind of file the text belongs in, where there is one. */
const CITE_NOTES: Partial<Record<CiteAction, string>> = { bibtex: ".bib", postMarkdown: ".md" };

function rememberedChoice(): CiteAction | null {
  try {
    return parseCiteChoice(localStorage.getItem(CITE_CHOICE_KEY));
  } catch {
    return null;
  }
}

/**
 * "Cite ▾" in the end bar (board 33, M347 and M348): copy a BibTeX or APA citation, a Markdown link or the
 * whole post as Markdown. The last choice is remembered and marked in the menu.
 */
export function CiteMenu({ source, slug }: { source: CitationSource; slug: string }) {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState<CiteAction | null>(null);
  const { outcome, tell } = useCopied();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);

  useEffect(() => setLast(rememberedChoice()), []);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { placement } = useFloatingMenu({ open, triggerRef, menuRef, onClose: close, minWidth: WIDTH });

  // Opens on the last choice, so the same one again is Enter alone.
  useEffect(() => {
    if (open) menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]")[Math.max(0, CITE_ACTIONS.indexOf(last ?? CITE_ACTIONS[0]))]?.focus();
  }, [open, last]);

  async function run(action: CiteAction) {
    close();
    const copied =
      action === "postMarkdown"
        ? await copyPostMarkdown(slug)
        : await copyText(citationText(action, source, new Date()));
    tell(copied);
    if (!copied) return;
    setLast(action);
    try {
      localStorage.setItem(CITE_CHOICE_KEY, action);
    } catch {
      // Private windows can refuse storage; the menu still works.
    }
  }

  const onMenuKey = (event: KeyboardEvent) => dropdownKey(event, menuRef.current, () => close(false));

  return (
    <>
      <button
        ref={triggerRef}
        className={`k-btn cite-btn${open ? " open" : ""}`}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {outcome === "copied" ? (
          <>
            <CheckMark />
            Copied
          </>
        ) : outcome === "failed" ? (
          "Couldn't copy"
        ) : (
          <>
            Cite
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <path d="m3 4.5 3 3 3-3" />
            </svg>
          </>
        )}
      </button>
      {open &&
        createPortal(
          <div
            ref={menuLeave}
            className={`k-menu${placement?.flipped ? " up" : ""}`}
            role="menu"
            aria-label="Cite this post"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, visibility: placement ? "visible" : "hidden" }}
            onKeyDown={onMenuKey}
          >
            {CITE_ACTIONS.map((action) => (
              <MenuRow key={action} icon={CITE_ICONS[action]} note={action === last ? "last used" : CITE_NOTES[action]} onClick={() => run(action)}>
                {CITE_LABELS[action]}
              </MenuRow>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
