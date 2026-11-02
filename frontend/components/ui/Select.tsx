"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { filterOptions, placeMenu, SEARCHABLE_FROM, stepIndex, typeaheadIndex, type MenuPlacement, type SelectOption } from "@/lib/select";

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** Id for a `<label htmlFor>`; use `ariaLabel` when there is no visible label. */
  id?: string;
  ariaLabel?: string;
  /** Shown when `value` matches no option. */
  placeholder?: string;
  disabled?: boolean;
  /** Filter field in the menu; on by default for long lists. */
  searchable?: boolean;
  mono?: boolean;
  className?: string;
}

const TYPEAHEAD_RESET_MS = 700;

/**
 * The site's dropdown: a listbox popover that replaces the browser's built-in dropdown. Keyboard follows the
 * WAI-ARIA select-only combobox (arrows, Home/End, type-ahead, Enter/Space, Escape returns focus to the button).
 */
export function Select({ value, options, onChange, id, ariaLabel, placeholder = "Choose…", disabled, searchable, mono, className }: SelectProps) {
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typed = useRef({ buffer: "", timer: 0 });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);

  const filterable = searchable ?? options.length > SEARCHABLE_FROM;
  const shown = filterOptions(options, query);
  const selected = options.find((option) => option.value === value);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    setQuery("");
    setPlacement(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openMenu = () => {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  };

  const choose = (option: SelectOption) => {
    if (option.value !== value) onChange(option.value);
    close();
  };

  const place = useCallback(() => {
    const trigger = triggerRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    setPlacement(
      placeMenu({
        trigger,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        naturalHeight: menu.scrollHeight,
        minWidth: 180,
      }),
    );
  }, []);

  // Measure before paint so the menu never flashes at the wrong spot.
  useLayoutEffect(() => {
    if (open) place();
  }, [open, place, shown.length]);

  useEffect(() => {
    if (!open) return;
    if (filterable) searchRef.current?.focus();
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    // Capture phase, so Escape closes only the menu and not a dialog around it.
    const onEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close();
    };
    const reposition = () => place();
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onEscape, true);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, filterable, close, place]);

  useEffect(() => {
    if (open && active >= 0) menuRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  useEffect(() => () => window.clearTimeout(typed.current.timer), []);

  const typeAhead = (char: string) => {
    window.clearTimeout(typed.current.timer);
    typed.current.buffer += char;
    typed.current.timer = window.setTimeout(() => (typed.current.buffer = ""), TYPEAHEAD_RESET_MS);
    const from = open ? active : options.findIndex((option) => option.value === value);
    const hit = typeaheadIndex(open ? shown : options, typed.current.buffer, from);
    if (hit < 0) return;
    if (open) setActive(hit);
    else if (options[hit].value !== value) onChange(options[hit].value);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (disabled) return;
    const key = event.key;
    if (!open) {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " ") {
        event.preventDefault();
        openMenu();
      } else if (key.length === 1 && !event.metaKey && !event.ctrlKey && !event.altKey) {
        typeAhead(key);
      }
      return;
    }
    if (key === "ArrowDown") setActive((i) => stepIndex(i, 1, shown.length));
    else if (key === "ArrowUp") setActive((i) => stepIndex(i, -1, shown.length));
    else if (key === "PageDown") setActive((i) => stepIndex(i, 8, shown.length));
    else if (key === "PageUp") setActive((i) => stepIndex(i, -8, shown.length));
    else if (key === "Home") setActive(shown.length ? 0 : -1);
    else if (key === "End") setActive(shown.length - 1);
    else if (key === "Enter" || (key === " " && !filterable)) {
      if (shown[active]) choose(shown[active]);
    } else if (key === "Tab") close(false);
    else if (key.length === 1 && !filterable && !event.metaKey && !event.ctrlKey) {
      typeAhead(key);
      return;
    } else return;
    event.preventDefault();
  };

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={ariaLabel}
        aria-activedescendant={open && !filterable && active >= 0 ? `${listId}-${active}` : undefined}
        disabled={disabled}
        className={`k-select${mono ? " mono" : ""}${className ? ` ${className}` : ""}`}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKeyDown}
      >
        <span className={selected ? "k-select-v" : "k-select-v ph"}>{selected?.label ?? placeholder}</span>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="m3 4.5 3 3 3-3" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            className={`k-menu${placement?.flipped ? " up" : ""}`}
            style={{
              top: placement?.top ?? 0,
              left: placement?.left ?? 0,
              width: placement?.width,
              maxHeight: placement?.maxHeight,
              visibility: placement ? "visible" : "hidden",
            }}
          >
            {filterable && (
              <input
                ref={searchRef}
                className="k-menu-q"
                role="combobox"
                aria-expanded
                aria-controls={listId}
                aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
                aria-label="Filter options"
                placeholder="Filter…"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
              />
            )}
            <div id={listId} role="listbox" aria-label={ariaLabel}>
              {shown.map((option, index) => (
                <div
                  key={option.value}
                  id={`${listId}-${index}`}
                  data-index={index}
                  role="option"
                  aria-selected={option.value === value}
                  className={`k-opt${index === active ? " on" : ""}${mono ? " mono" : ""}`}
                  onMouseMove={() => active !== index && setActive(index)}
                  onClick={() => choose(option)}
                >
                  <span>{option.label}</span>
                  {option.detail && <small>{option.detail}</small>}
                </div>
              ))}
              {shown.length === 0 && <div className="k-opt none">Nothing matches</div>}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
