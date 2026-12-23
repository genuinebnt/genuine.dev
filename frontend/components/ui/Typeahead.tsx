"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type InputHTMLAttributes, type KeyboardEvent, type Ref } from "react";
import { createPortal } from "react-dom";
import { readRecentSearches, rememberSearch } from "@/lib/search/recent";
import { highlightParts, rankSuggestions, type Suggestion } from "@/lib/search/suggest";
import { useRemoteSuggestions } from "@/lib/search/useSuggestions";
import { stepIndex } from "@/lib/select";
import { plural } from "../../lib/plural";
import { useFloatingPlacement } from "./useFloatingMenu";

export interface TypeaheadProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "onSubmit" | "role" | "list"> {
  value: string;
  onChange: (value: string) => void;
  /** Enter, or a click on a suggestion; receives the text now in the field. */
  onSubmit?: (value: string) => void;
  /** Suggestions held in the browser, matched instantly (prefix, typo and word-order tolerant). Keep the array stable. */
  items?: Suggestion[];
  /** Suggestions from the server, requested after a pause in typing and aborted when stale. */
  fetchSuggestions?: (query: string, signal: AbortSignal) => Promise<Suggestion[]>;
  /** Names this field's recent searches, shown when it is focused and empty. Omit for no history. */
  recentScope?: string;
  /** The list under the field shows the matches itself, so having nothing to suggest is not worth a popup over it. */
  listsMatches?: boolean;
  /** Most suggestions listed. */
  limit?: number;
  "aria-label": string;
  /** The field itself, for pages that focus it (the `/` shortcut). */
  ref?: Ref<HTMLInputElement>;
}

const NO_ITEMS: Suggestion[] = [];

/**
 * A search/filter field with live suggestions: the one input every search bar on the site uses, so each gets the same
 * behaviour. Arrows move, Enter takes the highlighted suggestion (or submits what was typed), Tab completes with it,
 * Escape closes. Follows the WAI-ARIA combobox-with-listbox pattern; the list is the shared `.k-menu` popover.
 */
export function Typeahead({
  value,
  onChange,
  onSubmit,
  items = NO_ITEMS,
  fetchSuggestions,
  recentScope,
  listsMatches = false,
  limit = 8,
  type = "search",
  onFocus,
  onKeyDown,
  ref,
  ...inputProps
}: TypeaheadProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);
  useImperativeHandle(ref, () => inputRef.current as HTMLInputElement);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);

  const typed = value.trim();
  const remote = useRemoteSuggestions(value, fetchSuggestions);
  const local = useMemo(() => rankSuggestions(items, value, limit), [items, value, limit]);
  const listed = useMemo((): Suggestion[] => {
    if (!typed) return recent.map((text) => ({ value: text, detail: "recent" }));
    const seen = new Set(local.map((s) => s.value.toLowerCase()));
    return [...local, ...remote.items.filter((s) => !seen.has(s.value.toLowerCase()))].slice(0, limit);
  }, [typed, recent, local, remote.items, limit]);
  const hasSource = items.length > 0 || fetchSuggestions !== undefined;
  const noMatches = !listsMatches && typed !== "" && hasSource && !remote.pending && listed.length === 0;
  const visible = open && (listed.length > 0 || noMatches || (remote.pending && typed !== ""));

  const close = (returnFocus: boolean) => {
    setOpen(false);
    setActive(-1);
    if (returnFocus) inputRef.current?.focus();
  };
  const placement = useFloatingPlacement({ open: visible, triggerRef: inputRef, menuRef, onClose: close, minWidth: 240, measureKey: listed.length });

  useEffect(() => {
    if (visible && active >= 0) menuRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [visible, active]);

  const accept = (suggestion: Suggestion, submit: boolean) => {
    onChange(suggestion.value);
    setOpen(false);
    setActive(-1);
    if (!submit) return;
    if (recentScope) rememberSearch(suggestion.value, recentScope);
    onSubmit?.(suggestion.value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented) return;
    const key = event.key;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (!visible) {
        setOpen(true);
        return;
      }
      setActive((at) => (key === "ArrowUp" && at <= 0 ? -1 : stepIndex(at, key === "ArrowDown" ? 1 : -1, listed.length)));
    } else if (key === "Enter") {
      if (visible && listed[active]) {
        event.preventDefault();
        accept(listed[active], true);
      } else {
        if (recentScope) rememberSearch(value, recentScope);
        setOpen(false);
        onSubmit?.(value);
      }
    } else if (key === "Tab" && visible && typed !== "") {
      const completion = listed[Math.max(active, 0)];
      if (completion && completion.value !== value) {
        event.preventDefault();
        accept(completion, false);
      }
    }
  };

  const listboxId = `${listId}-list`;
  return (
    <>
      <input {...fieldProps("search")}
        {...inputProps}
        ref={inputRef}
        type={type}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={visible ? listboxId : undefined}
        aria-activedescendant={visible && active >= 0 ? `${listId}-${active}` : undefined}
        onChange={(event) => {
          onChange(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={(event) => {
          onFocus?.(event);
          if (recentScope) setRecent(readRecentSearches(recentScope));
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
      />
      {visible &&
        createPortal(
          <div
            ref={menuLeave}
            className={`k-menu k-suggest${placement?.flipped ? " up" : ""}`}
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, maxHeight: placement?.maxHeight, visibility: placement ? "visible" : "hidden" }}
            // Keeps focus in the field while a suggestion is pressed.
            onMouseDown={(event) => event.preventDefault()}
          >
            <div id={listboxId} role="listbox" aria-label={`${inputProps["aria-label"]} suggestions`}>
              {listed.map((suggestion, index) => (
                <div
                  key={suggestion.value}
                  id={`${listId}-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={index === active}
                  className={`k-opt${index === active ? " on" : ""}`}
                  onMouseMove={() => active !== index && setActive(index)}
                  onClick={() => accept(suggestion, true)}
                >
                  <span>
                    {highlightParts(suggestion.label ?? suggestion.value, value).map((part, at) => (part.hit ? <mark key={at}>{part.text}</mark> : part.text))}
                  </span>
                  {suggestion.detail && <small>{suggestion.detail}</small>}
                </div>
              ))}
              {noMatches && <div className="k-opt none">No suggestions for “{typed}”</div>}
              {remote.pending && listed.length === 0 && <div className="k-opt none">Searching…</div>}
            </div>
            <div className="k-spoken" role="status">
              {listed.length > 0 ? plural(listed.length, "suggestion") : ""}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
