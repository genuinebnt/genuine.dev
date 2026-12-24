"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLayer } from "../hooks/useLayer";
import { useSignedIn } from "../lib/auth/useSignedIn";
import { isTyping, JUMP_HINT_AFTER_MS, JUMP_HINT_MS, jumpsFor, resolveShortcut, shortcutGroupsFor, type PendingPrefix, type ShortcutAction } from "../lib/shortcuts";
import { useRunAction } from "../lib/useRunAction";
import { KeyHint } from "./KeyHint";

/**
 * Global single-key shortcuts and the `?` sheet (docs/redesign Shortcuts board).
 * ⌘K itself belongs to the command palette; this adds `/` as a second way in. A pause after `G` shows where it can go.
 */
export default function KeyboardShortcuts({ readerShortcuts = true }: { readerShortcuts?: boolean }) {
  const [open, setOpen] = useState(false);
  const [jumping, setJumping] = useState(false);
  const pending = useRef<PendingPrefix>(null);
  const hint = useRef<number | undefined>(undefined);
  const run = useRunAction();
  const signedIn = useSignedIn();
  const pathname = usePathname();
  useLayer(open, () => setOpen(false));

  useEffect(() => {
    function perform(action: ShortcutAction) {
      // `?` toggles the sheet here; elsewhere (the palette) it only opens it.
      if (action.kind === "help") setOpen((o) => !o);
      else run(action);
    }

    const closeHint = () => {
      window.clearTimeout(hint.current);
      setJumping(false);
    };
    const hintAtJumps = () => {
      hint.current = window.setTimeout(() => {
        // The reader is given the time to read it before `G` stops waiting.
        pending.current = { key: "g", until: performance.now() + JUMP_HINT_MS };
        setJumping(true);
        hint.current = window.setTimeout(closeHint, JUMP_HINT_MS);
      }, JUMP_HINT_AFTER_MS);
    };

    function onKey(e: KeyboardEvent) {
      closeHint();
      // A page that handled the key first (the graph's own `/` find) keeps it.
      if (e.defaultPrevented) return;
      // The owner can turn the single keys off for readers; Escape and the palette's own keys are untouched.
      if (!readerShortcuts && !signedIn && e.key !== "Escape") return;
      if (e.key === "Escape") {
        pending.current = null;
        setOpen(false);
        return;
      }
      const result = resolveShortcut(
        {
          key: e.key,
          modified: e.metaKey || e.ctrlKey || e.altKey,
          typing: isTyping(e.target),
          signedIn,
          now: performance.now(),
        },
        pending.current,
      );
      pending.current = result.pending;
      if (result.pending) hintAtJumps();
      if (result.action) {
        e.preventDefault();
        perform(result.action);
      }
    }
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-kbd-help", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-kbd-help", onOpen);
      closeHint();
    };
  }, [run, signedIn, readerShortcuts]);

  if (jumping && !open) {
    return (
      <div ref={leaveMotion} className="sk-jump" role="status">
        <b>G</b>
        <span>then</span>
        {jumpsFor(signedIn).map(({ key, label }) => (
          <i key={key}>
            <kbd>{key.toUpperCase()}</kbd>
            {label}
          </i>
        ))}
      </div>
    );
  }
  if (!open) return null;

  return (
    <div ref={leaveMotion} className="sk-overlay" onClick={() => setOpen(false)} role="presentation">
      <div className="sk-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="sk-head">
          <h1 className="sk-title">
            Keyboard <em className="rgb">shortcuts.</em>
          </h1>
          <button type="button" className="sk-close" onClick={() => setOpen(false)}>
            Close <KeyHint>esc</KeyHint>
          </button>
        </div>
        <div className="keys">
          {shortcutGroupsFor(pathname, signedIn).map((group) => (
            <div key={group.title}>
              <h4>{group.title}</h4>
              {group.rows.map((row) => (
                <div key={row.label}>
                  <span>{row.label}</span>
                  <span>
                    {row.keys.map((key, i) =>
                      key === "or" ? (
                        <span key={i}> or </span>
                      ) : (
                        <KeyHint key={i}>{key}</KeyHint>
                      ),
                    )}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
