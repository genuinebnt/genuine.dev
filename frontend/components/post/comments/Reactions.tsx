"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useFloatingMenu } from "@/components/ui/useFloatingMenu";
import { REACTIONS, setReaction, withReaction, type ReactionKind, type ThreadComment } from "@/lib/discussions";
import { useLeaveRef } from "@/lib/leaveMotion";
import { useDiscussion } from "./context";

const SIGN_IN_TO_REACT = "Sign in with GitHub to react";
/** Eight buttons in a row, so the popup is kept on screen near the right edge. */
const PICKER_WIDTH = 296;

/** The eight reactions in a small popup, from the "add" chip. */
function Picker({ onPick }: { onPick: (kind: ReactionKind) => void }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);
  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { placement } = useFloatingMenu({ open, triggerRef, menuRef, onClose: close, minWidth: PICKER_WIDTH });

  useEffect(() => {
    if (open && placement) menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
  }, [open, placement]);

  const onMenuKey = (event: KeyboardEvent) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (step) items[(at + step + items.length) % items.length]?.focus();
    else if (event.key === "Home") items[0]?.focus();
    else if (event.key === "End") items[items.length - 1]?.focus();
    else if (event.key === "Tab") close(false);
    else return;
    event.preventDefault();
  };

  return (
    <>
      <button ref={triggerRef} type="button" className="cm-rx add" aria-label="Add a reaction" aria-haspopup="menu" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        ☺+
      </button>
      {open &&
        createPortal(
          <div
            ref={menuLeave}
            className={`k-menu cm-picker${placement?.flipped ? " up" : ""}`}
            role="menu"
            aria-label="Add a reaction"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, visibility: placement ? "visible" : "hidden" }}
            onKeyDown={onMenuKey}
          >
            {REACTIONS.map(({ kind, glyph, label }) => (
              <button
                key={kind}
                type="button"
                role="menuitem"
                aria-label={label}
                data-tip={label}
                onClick={() => {
                  close();
                  onPick(kind);
                }}
              >
                {glyph}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/** A comment's reaction chips and the chip that adds one. Signed out, each leads to sign-in. */
export function Reactions({ comment, onError }: { comment: ThreadComment; onError: (problem: string | null) => void }) {
  const { viewer, signIn, act } = useDiscussion();
  const [shown, setShown] = useState(comment.reactions);
  useEffect(() => setShown(comment.reactions), [comment.reactions]);

  async function give(kind: ReactionKind, on: boolean) {
    setShown((current) => withReaction(current, kind, on));
    const problem = await act(() => setReaction(comment.id, kind, on));
    onError(problem);
    if (problem) setShown(comment.reactions);
  }

  return (
    <>
      {REACTIONS.map(({ kind, glyph, label }) => {
        const reaction = shown.find((r) => r.kind === kind);
        if (!reaction) return null;
        return viewer ? (
          <button key={kind} type="button" className={`cm-rx${reaction.mine ? " on" : ""}`} aria-pressed={reaction.mine} aria-label={`${label}, ${reaction.count}`} onClick={() => give(kind, !reaction.mine)}>
            {glyph} {reaction.count}
          </button>
        ) : (
          <a key={kind} className="cm-rx" href={signIn} data-tip={SIGN_IN_TO_REACT} aria-label={`${label}, ${reaction.count}. ${SIGN_IN_TO_REACT}`}>
            {glyph} {reaction.count}
          </a>
        );
      })}
      {viewer ? (
        <Picker onPick={(kind) => give(kind, true)} />
      ) : (
        <a className="cm-rx add" href={signIn} data-tip={SIGN_IN_TO_REACT} aria-label={SIGN_IN_TO_REACT}>
          ☺+
        </a>
      )}
    </>
  );
}
