"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { filterOptions, SEARCHABLE_FROM, stepIndex, typeaheadIndex, type SelectOption } from "@/lib/select";
import { useFieldControl } from "./fieldControl";
import LineIcon from "./LineIcon";
import { useFloatingMenu } from "./useFloatingMenu";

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
  /**
   * Typing text no option matches offers `Create "text"`, so the value can be anything; a function gives the rows to offer
   * for the text instead. Implies a filter field.
   */
  creatable?: boolean | ((typed: string) => SelectOption[]);
  className?: string;
}

const TYPEAHEAD_RESET_MS = 700;

/**
 * The site's dropdown: a listbox popover that replaces the browser's built-in dropdown. Keyboard follows the
 * WAI-ARIA select-only combobox (arrows, Home/End, type-ahead, Enter/Space, Escape returns focus to the button).
 */
export function Select({ value, options, onChange, id, ariaLabel, placeholder = "Choose…", disabled, searchable, mono, creatable, className }: SelectProps) {
  useFieldControl(disabled ? null : { kind: "choice", value, choices: options, open: creatable === true, set: onChange });
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuLeave = useLeaveRef(menuRef);
  const searchRef = useRef<HTMLInputElement>(null);
  const typed = useRef({ buffer: "", timer: 0 });
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);

  const filterable = Boolean(creatable) || (searchable ?? options.length > SEARCHABLE_FROM);
  const matches = filterOptions(options, query);
  const wanted = query.trim();
  const isNew = wanted !== "" && !options.some((option) => option.label.toLowerCase() === wanted.toLowerCase());
  const created = !creatable || !isNew ? [] : creatable === true ? [{ value: wanted, label: `Create “${wanted}”` }] : creatable(wanted);
  const shown = [...matches, ...created];
  const selected = options.find((option) => option.value === value) ?? (creatable && value ? { value, label: value } : undefined);

  const close = useCallback((returnFocus = true) => {
    setOpen(false);
    setQuery("");
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const openMenu = () => {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  };

  const { placement, leave } = useFloatingMenu({ open, triggerRef, menuRef, onClose: close, minWidth: 180, measureKey: shown.length });

  const choose = (option: SelectOption) => {
    // Some choices change the address, so the menu's own history entry has to be gone first.
    if (option.value !== value) void leave().then(() => onChange(option.value));
    close();
  };

  useEffect(() => {
    if (open && filterable) searchRef.current?.focus();
  }, [open, filterable]);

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
        data-empty={value === "" || undefined}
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
            ref={menuLeave}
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
              <input {...fieldProps("search")}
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
                  {option.value === value && <LineIcon name="check" size={15} />}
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
