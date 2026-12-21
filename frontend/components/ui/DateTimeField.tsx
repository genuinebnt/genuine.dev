"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { calendarGrid, formatScheduleDisplay, monthLabel, parseIsoDate, todayIso, toIsoDate } from "@/lib/calendar";
import { DEFAULT_TIME, joinLocalInput, parseTime, shiftDate, shiftMonth, splitLocalInput, stepTime } from "@/lib/dateTime";
import { useFloatingMenu } from "./useFloatingMenu";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

interface DateTimeFieldProps {
  /** Local `YYYY-MM-DDTHH:mm`, or "" for none; just `YYYY-MM-DD` with `dateOnly`. */
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  autoFocus?: boolean;
  /** A day without a time (a due date): the picker has no time field and the value is `YYYY-MM-DD`. */
  dateOnly?: boolean;
}

/** Replaces the browser date-and-time input: a month grid with arrow-key navigation and a typed time. */
export function DateTimeField({ value, onChange, ariaLabel, className, autoFocus, dateOnly = false }: DateTimeFieldProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { date, time } = splitLocalInput(value);
  const today = todayIso();
  const [cursor, setCursor] = useState(date || today.iso);
  const [timeDraft, setTimeDraft] = useState(time);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };
  const placement = useFloatingMenu({ open, triggerRef, menuRef: popRef, onClose: close, minWidth: 264, measureKey: cursor.slice(0, 7) });

  useEffect(() => {
    if (autoFocus) triggerRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (open) popRef.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [open, cursor]);

  const openPicker = () => {
    setCursor(date || today.iso);
    setTimeDraft(time);
    setOpen(true);
  };

  const pickDate = (iso: string) => onChange(dateOnly ? iso : joinLocalInput(iso, time));
  const commitTime = (text: string) => {
    const parsed = parseTime(text);
    if (!parsed) return setTimeDraft(time);
    setTimeDraft(parsed);
    onChange(joinLocalInput(date || cursor, parsed));
  };

  const onGridKey = (event: KeyboardEvent) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => shiftDate(cursor, -1),
      ArrowRight: () => shiftDate(cursor, 1),
      ArrowUp: () => shiftDate(cursor, -7),
      ArrowDown: () => shiftDate(cursor, 7),
      PageUp: () => shiftMonth(cursor, -1),
      PageDown: () => shiftMonth(cursor, 1),
      Home: () => shiftDate(cursor, -new Date(`${cursor}T00:00`).getDay()),
      End: () => shiftDate(cursor, 6 - new Date(`${cursor}T00:00`).getDay()),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setCursor(move());
  };

  const view = parseIsoDate(cursor) ?? parseIsoDate(today.iso)!;
  const cells = calendarGrid(view.year, view.month);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={`k-select mono${className ? ` ${className}` : ""}`}
        onClick={() => (open ? close(false) : openPicker())}
      >
        <span className={value ? "k-select-v" : "k-select-v ph"}>{formatScheduleDisplay(value) || "Pick a date"}</span>
        <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
          <rect x="1.5" y="2.5" width="9" height="8" rx="1.5" />
          <path d="M1.5 5h9M4 1.5v2M8 1.5v2" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            role="dialog"
            aria-label={ariaLabel}
            className="k-menu k-cal"
            style={{ top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, maxHeight: placement?.maxHeight, visibility: placement ? "visible" : "hidden" }}
          >
            <div className="k-cal-head">
              <button type="button" aria-label="Previous month" onClick={() => setCursor(shiftMonth(cursor, -1))}>
                ‹
              </button>
              <b aria-live="polite">{monthLabel(view.year, view.month)}</b>
              <button type="button" aria-label="Next month" onClick={() => setCursor(shiftMonth(cursor, 1))}>
                ›
              </button>
            </div>
            <div className="k-cal-dow" aria-hidden="true">
              {WEEKDAYS.map((day, index) => (
                <span key={index}>{day}</span>
              ))}
            </div>
            <div className="k-cal-grid" role="grid" onKeyDown={onGridKey}>
              {cells.map((day, index) => {
                if (day === null) return <span key={index} />;
                const iso = toIsoDate(view.year, view.month, day);
                return (
                  <button
                    key={index}
                    type="button"
                    data-day={iso}
                    tabIndex={iso === cursor ? 0 : -1}
                    aria-pressed={iso === date}
                    aria-label={new Date(`${iso}T00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
                    className={`${iso === date ? "on" : ""}${iso === today.iso ? " today" : ""}`}
                    onClick={() => {
                      setCursor(iso);
                      pickDate(iso);
                    }}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <div className="k-cal-foot">
              {!dateOnly && (
              <label>
                <span className="k-lab">Time</span>
                <input
                  className="k-inp mono"
                  inputMode="numeric"
                  placeholder={DEFAULT_TIME}
                  value={timeDraft}
                  aria-label="Time, 24-hour"
                  onChange={(event) => setTimeDraft(event.target.value)}
                  onBlur={(event) => event.target.value !== time && commitTime(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitTime(event.currentTarget.value);
                      close(true);
                    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                      event.preventDefault();
                      const next = stepTime(timeDraft || time, (event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 60 : 5));
                      setTimeDraft(next);
                      onChange(joinLocalInput(date || cursor, next));
                    }
                  }}
                />
              </label>
              )}
              <button type="button" className="k-btn xs" onClick={() => setCursor(today.iso)}>
                Today
              </button>
              <button type="button" className="k-btn xs go" onClick={() => close(true)}>
                Done
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
