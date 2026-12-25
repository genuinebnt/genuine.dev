"use client";

import { useLeaveRef } from "@/lib/leaveMotion";
import { fieldProps } from "@/lib/fieldKinds";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { calendarGrid, monthLabel, parseIsoDate, todayIso, toIsoDate } from "@/lib/calendar";
import { DEFAULT_TIME, chipLabel, joinLocalInput, parseTime, shiftDate, shiftMonth, splitLocalInput, stepTime } from "@/lib/dateTime";
import { parseWhen, presetDates, type Looking } from "@/lib/naturalDate";
import { usePhone } from "@/lib/phone";
import { useFloatingMenu } from "./useFloatingMenu";
import { Scrim } from "./Scrim";
import { formatDay, weekColumn, weekOrder, weekdayName } from "@/lib/dates";
import LineIcon from "./LineIcon";
import ErrorNote from "./ErrorNote";

// The week starts on the owner's chosen day (Monday by default, as the board draws it).
const weekdayLetters = () => weekOrder().map((weekday) => weekdayName(weekday)[0]);
const weekColumnOf = (iso: string) => weekColumn(new Date(`${iso}T00:00`).getDay());

interface DateTimeFieldProps {
  id?: string;
  /** Local `YYYY-MM-DDTHH:mm` (or `YYYY-MM-DD` with `dateOnly`), or "" for none. */
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  /** Takes the focus as it opens, for a keyboard; a touch screen waits for a tap. */
  autoFocus?: boolean;
  /** A date with no time of day: a filter or a range's start. */
  dateOnly?: boolean;
  /** Offers "Clear" for a field that may stay empty (a filter). */
  clearable?: boolean;
  /** For a toolbar: the field and the chip on one line, and the presets inside the month sheet. */
  compact?: boolean;
  /** What to type, shown as the placeholder and in the "couldn't read that" hint. */
  example?: string;
  /** A field for a past date (a filter's "since"): a day with no year means the latest one that has passed, and the presets look back. */
  looking?: Looking;
  /** The visible name of the field, for a toolbar where the placeholder is only an example. */
  label?: string;
}

/** The zone the times are in, written out ("India Standard Time"); empty until the browser has told us. */
function useTimeZoneName(): string {
  const [name, setName] = useState("");
  useEffect(() => {
    const part = new Intl.DateTimeFormat("en-GB", { timeZoneName: "long" }).formatToParts(new Date()).find((piece) => piece.type === "timeZoneName");
    setName(part?.value ?? "");
  }, []);
  return name;
}

/**
 * The one date and time field (board 33, M353): type it ("tomorrow 9:00"), tap it on the month sheet, or use a preset; the chosen
 * value shows as a chip with the time zone beside it. A popover on a desktop, a sheet from the bottom on a phone.
 */
export function DateTimeField({ id, value, onChange, ariaLabel, className, autoFocus, dateOnly = false, clearable = false, compact = false, example, looking = "ahead", label }: DateTimeFieldProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const popLeave = useLeaveRef(popRef);
  const phone = usePhone();
  const zone = useTimeZoneName();
  const [open, setOpen] = useState(false);
  const { date, time } = splitLocalInput(dateOnly ? `${value}T${DEFAULT_TIME}` : value);
  const [today, setToday] = useState<string | null>(null);
  const [cursor, setCursor] = useState(date || todayIso().iso);
  const [timeDraft, setTimeDraft] = useState(time);
  const [typed, setTyped] = useState("");
  const [unread, setUnread] = useState(false);

  // "Today" is read after mount, so a page drawn on the server never disagrees with the browser's clock.
  useEffect(() => setToday(todayIso().iso), []);

  const close = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) openerRef.current?.focus();
  };
  const { placement } = useFloatingMenu({ open, triggerRef: rowRef, menuRef: popRef, onClose: close, minWidth: 264, measureKey: cursor.slice(0, 7) });

  useEffect(() => {
    // Under a finger the focus brings the keyboard up over the presets and the month, which need no typing.
    if (autoFocus && !window.matchMedia("(pointer: coarse)").matches) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (open) popRef.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [open, cursor]);

  const openSheet = () => {
    setCursor(date || todayIso().iso);
    setTimeDraft(time);
    setOpen(true);
  };

  const emit = (isoDate: string, clock: string) => {
    setTyped("");
    setUnread(false);
    onChange(dateOnly ? isoDate : joinLocalInput(isoDate, clock));
  };
  const pickDate = (iso: string) => emit(iso, time);

  // What the phrase says so far, shown in the chip before it is committed; a phrase that is not a date shows nothing (it is never guessed).
  const reading = typed.trim() ? parseWhen(typed, new Date(), looking) : null;
  const previewValue = reading ? (dateOnly ? reading.date : joinLocalInput(reading.date, reading.time ?? time)) : "";

  const commitTyped = () => {
    if (!typed.trim()) return setUnread(false);
    const read = parseWhen(typed, new Date(), looking);
    if (!read) return setUnread(true);
    emit(read.date, read.time ?? time);
  };

  const commitTime = (text: string) => {
    const parsed = parseTime(text);
    if (!parsed) return setTimeDraft(time);
    setTimeDraft(parsed);
    emit(date || cursor, parsed);
  };

  const onGridKey = (event: KeyboardEvent) => {
    const moves: Record<string, () => string> = {
      ArrowLeft: () => shiftDate(cursor, -1),
      ArrowRight: () => shiftDate(cursor, 1),
      ArrowUp: () => shiftDate(cursor, -7),
      ArrowDown: () => shiftDate(cursor, 7),
      PageUp: () => shiftMonth(cursor, -1),
      PageDown: () => shiftMonth(cursor, 1),
      Home: () => shiftDate(cursor, -weekColumnOf(cursor)),
      End: () => shiftDate(cursor, 6 - weekColumnOf(cursor)),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    setCursor(move());
  };

  const sample = example ?? (dateOnly ? "tomorrow" : "tomorrow 9:00");
  const presets = today ? presetDates(new Date()) : null;
  const choices: { label: string; iso: string | null }[] =
    looking === "back"
      ? [
          { label: "Today", iso: presets?.today ?? null },
          { label: "Yesterday", iso: presets?.yesterday ?? null },
          { label: "A week ago", iso: presets?.weekAgo ?? null },
        ]
      : [
          { label: "Today", iso: presets?.today ?? null },
          { label: "Tomorrow", iso: presets?.tomorrow ?? null },
          { label: "Next Tue", iso: presets?.nextTuesday ?? null },
        ];

  const presetRow = (
    <div className="dtf-presets" role="group" aria-label="Quick dates">
          {choices.map(({ label, iso }) => (
            <button key={label} type="button" className={`dtf-chip${iso && iso === date ? " s" : ""}`} aria-pressed={iso !== null && iso === date} disabled={!iso} onClick={() => iso && pickDate(iso)}>
              {label}
            </button>
          ))}
        </div>
  );

  const view = parseIsoDate(cursor) ?? parseIsoDate(todayIso().iso)!;
  const cells = calendarGrid(view.year, view.month);

  const sheet = (
    <div
      ref={popLeave}
      role="dialog"
      aria-label={ariaLabel}
      className={`k-menu k-cal${phone ? " sheet" : ""}`}
      style={phone ? undefined : { top: placement?.top ?? 0, left: placement?.left ?? 0, width: placement?.width, maxHeight: placement?.maxHeight, visibility: placement ? "visible" : "hidden" }}
    >
      {compact && presetRow}
      <div className="k-cal-head">
        <button type="button" aria-label="Previous month" onClick={() => setCursor(shiftMonth(cursor, -1))}>
          <LineIcon name="previous" />
        </button>
        <b aria-live="polite">{monthLabel(view.year, view.month)}</b>
        <button type="button" aria-label="Next month" onClick={() => setCursor(shiftMonth(cursor, 1))}>
          <LineIcon name="next" />
        </button>
      </div>
      <div className="k-cal-dow" aria-hidden="true">
        {weekdayLetters().map((day, index) => (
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
              aria-label={formatDay(iso, { weekday: "long", month: "long", year: "always" })}
              className={`${iso === date ? "on" : ""}${iso === today ? " today" : ""}`}
              onClick={() => {
                setCursor(iso);
                pickDate(iso);
                if (dateOnly) close(true);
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
            <input {...fieldProps("number")}
              className="k-inp mono"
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
                  emit(date || cursor, next);
                }
              }}
            />
          </label>
        )}
        {clearable && value && (
          <button
            type="button"
            className="k-btn xs"
            onClick={() => {
              setTyped("");
              onChange("");
              close(true);
            }}
          >
            Clear
          </button>
        )}
        <button type="button" className="k-btn xs go" onClick={() => close(true)}>
          Done
        </button>
      </div>
    </div>
  );

  return (
    <div className={`dtf${compact ? " compact" : ""}${className ? ` ${className}` : ""}`} data-tile="datetime-field">
      {label && <span className="k-lab dtf-label">{label}</span>}
      <div ref={rowRef} className="dtf-row">
        <input {...fieldProps("code")}
          ref={inputRef}
          id={id}
          className={`k-inp mono${unread ? " err" : ""}`}
          type="text"
          aria-label={ariaLabel}
          aria-invalid={unread || undefined}
          aria-describedby={unread ? "dtf-unread" : undefined}
          placeholder={sample}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            setUnread(false);
          }}
          onBlur={commitTyped}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            commitTyped();
          }}
        />
        <button ref={openerRef} type="button" className="dtf-open" aria-label={`${ariaLabel}: open the month`} aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close(false) : openSheet())}>
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
            <rect x="1.5" y="2.5" width="9" height="8" rx="1.5" />
            <path d="M1.5 5h9M4 1.5v2M8 1.5v2" />
          </svg>
        </button>
      </div>
      {unread && (
        <ErrorNote id="dtf-unread">
          Couldn’t read that. Try “{sample}”.
        </ErrorNote>
      )}
      {previewValue ? (
        <span className="dtf-chip s" aria-live="polite">
          {chipLabel(previewValue, new Date())}
        </span>
      ) : value ? (
        <span className="dtf-chip a">{chipLabel(value, new Date())}</span>
      ) : compact ? null : (
        <span className="dtf-chip none">No date</span>
      )}
      {!dateOnly && !compact && zone && <span className="dtf-zone">{zone}</span>}
      {!compact && presetRow}
      {open && createPortal(phone ? <><Scrim className="k-cal-scrim" onClose={() => close(false)} />{sheet}</> : sheet, document.body)}
    </div>
  );
}
