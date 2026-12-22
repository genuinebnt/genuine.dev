"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CITE_ACTIONS, CITE_CHOICE_KEY, CITE_LABELS, citationText, parseCiteChoice, type CitationSource, type CiteAction } from "../../lib/citation";
import { COPIED_MS } from "../../lib/copyCheck";
import { copyPostMarkdown } from "../../lib/postMarkdown";
import CheckMark from "../ui/CheckMark";
import { useFloatingMenu } from "../ui/useFloatingMenu";

type Outcome = "copied" | "failed" | null;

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
  const [outcome, setOutcome] = useState<Outcome>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);

  useEffect(() => setLast(rememberedChoice()), []);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { placement } = useFloatingMenu({ open, triggerRef, menuRef, onClose: close, minWidth: 200 });

  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
  }, [open]);

  async function run(action: CiteAction) {
    close();
    const copied =
      action === "postMarkdown"
        ? await copyPostMarkdown(slug)
        : await navigator.clipboard.writeText(citationText(action, source, new Date())).then(() => true, () => false);
    setOutcome(copied ? "copied" : "failed");
    window.setTimeout(() => setOutcome(null), COPIED_MS * 2);
    if (!copied) return;
    setLast(action);
    try {
      localStorage.setItem(CITE_CHOICE_KEY, action);
    } catch {
      // Private windows can refuse storage; the menu still works.
    }
  }

  const onMenuKey = (event: KeyboardEvent) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) items[(at + step + items.length) % items.length]?.focus();
    else if (event.key === "Home") items[0]?.focus();
    else if (event.key === "End") items[items.length - 1]?.focus();
    else if (event.key === "Tab") close(false);
    else return;
    event.preventDefault();
  };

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
            className={`k-menu cite-menu${placement?.flipped ? " up" : ""}`}
            role="menu"
            aria-label="Cite this post"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, minWidth: placement?.width, width: "max-content", visibility: placement ? "visible" : "hidden" }}
            onKeyDown={onMenuKey}
          >
            {CITE_ACTIONS.map((action) => (
              <button key={action} type="button" role="menuitem" className={action === last ? "on" : undefined} onClick={() => run(action)}>
                {CITE_LABELS[action]}
                {action === last && <span>last used</span>}
                {action === "postMarkdown" && action !== last && <span>.md</span>}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
