"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSignedIn } from "../lib/auth/useSignedIn";
import { editHref } from "../lib/navigation";
import { SHORTCUT_GROUPS, resolveShortcut, type PendingPrefix, type ShortcutAction } from "../lib/shortcuts";
import { readReadingPrefs, writeReadingPrefs } from "../lib/siteExtras";
import { isLightTheme, resolveVariantForMode, setSessionTheme } from "../lib/theme";

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

/**
 * Global single-key shortcuts and the `?` sheet (docs/redesign Shortcuts board).
 * ⌘K itself belongs to the command palette; this adds `/` as a second way in.
 */
export default function KeyboardShortcuts() {
  const [open, setOpen] = useState(false);
  const pending = useRef<PendingPrefix>(null);
  const router = useRouter();
  const pathname = usePathname();
  const signedIn = useSignedIn();

  useEffect(() => {
    function perform(action: ShortcutAction) {
      switch (action.kind) {
        case "search":
          window.dispatchEvent(new CustomEvent("open-cmdk"));
          break;
        case "help":
          setOpen((o) => !o);
          break;
        case "toggle-mode":
          setSessionTheme(resolveVariantForMode(isLightTheme() ? "dark" : "light"));
          break;
        case "toggle-zen":
          writeReadingPrefs({ focusMode: !readReadingPrefs().focusMode });
          break;
        case "edit-page": {
          const href = editHref(pathname);
          if (href) router.push(href);
          break;
        }
        case "new-post":
          router.push("/admin/new");
          break;
        case "go":
          router.push(action.href);
          break;
      }
    }

    function onKey(e: KeyboardEvent) {
      // A page that handled the key first (the graph's own `/` find) keeps it.
      if (e.defaultPrevented) return;
      if (e.key === "Escape") {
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
    };
  }, [pathname, router, signedIn]);

  if (!open) return null;

  return (
    <div className="sk-overlay" onClick={() => setOpen(false)} role="presentation">
      <div className="sk-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="sk-head">
          <h1 className="sk-title">
            Keyboard <em className="rgb">shortcuts.</em>
          </h1>
          <button type="button" className="sk-close" onClick={() => setOpen(false)}>
            Close <kbd>esc</kbd>
          </button>
        </div>
        <div className="sk-keys">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title}>
              <h4>{group.title}</h4>
              {group.rows.map((row) => (
                <div key={row.label} className="sk-row">
                  <span>{row.label}</span>
                  <span>
                    {row.keys.map((key, i) =>
                      key === "or" ? (
                        <span key={i}> or </span>
                      ) : (
                        <kbd key={i}>{key}</kbd>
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
