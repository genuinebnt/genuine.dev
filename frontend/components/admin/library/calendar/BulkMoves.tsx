"use client";

import { useState } from "react";
import type { AdminItem, PublishingSlot } from "../../../../lib/admin/types";
import { pushBack, seriesToSpread, spreadSeries, type Move } from "../../../../lib/calendarMoves";
import { clock, minutesOf } from "../../../../lib/calendarWeek";
import { plural } from "../../../../lib/plural";
import { dayKey } from "../../../../lib/publishingCalendar";
import { SHORT_DATE } from "./constants";

type Open = { kind: "push" } | { kind: "spread"; series: string };
const STEPS = [
  { days: 1, label: "1 day" },
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
];

const when = (iso: string) => `${SHORT_DATE.format(new Date(iso))} ${clock(minutesOf(iso))}`;

/**
 * Moving several posts at once from the day card (board 32): push this day's and every later scheduled post back
 * (M339), or spread a series' unfinished parts one per week on the best slot (M338). The plan is listed before
 * anything moves, and one Undo puts every post back.
 */
export default function BulkMoves({
  rows,
  slots,
  dayKeyValue,
  todayKey,
  busy,
  onMove,
}: {
  rows: AdminItem[];
  slots: PublishingSlot[];
  dayKeyValue: string;
  todayKey: string;
  busy: boolean;
  onMove: (moves: Move[], text: string) => Promise<void>;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const [days, setDays] = useState(7);

  const pushable = pushBack(rows, dayKeyValue, 1).length > 0;
  const series = seriesToSpread(rows);
  if (!pushable && series.length === 0) return null;

  const busyDays = new Set(rows.filter((row) => row.status !== "draft").map((row) => dayKey(new Date(row.scheduled_at ?? row.published_at ?? row.updated_at))));
  const chosen = open?.kind === "spread" ? series.find((entry) => entry.slug === open.series) : undefined;
  const moves = open?.kind === "push" ? pushBack(rows, dayKeyValue, days) : chosen ? spreadSeries(chosen.parts, slots, todayKey, busyDays) : [];
  const text =
    open?.kind === "push"
      ? `Pushed ${plural(moves.length, "post")} back ${STEPS.find((step) => step.days === days)?.label}`
      : `Scheduled ${moves.length} parts of “${chosen?.name}”`;

  return (
    <div className="c-bulk">
      {!open && (
        <div className="c-acts">
          {pushable && (
            <button type="button" className="k-btn xs" onClick={() => setOpen({ kind: "push" })}>
              Push this and later posts back…
            </button>
          )}
          {series.map((entry) => (
            <button key={entry.slug} type="button" className="k-btn xs" onClick={() => setOpen({ kind: "spread", series: entry.slug })}>
              Spread “{entry.name}”…
            </button>
          ))}
        </div>
      )}
      {open && (
        <div className="c-bulk-panel" role="group" aria-label={open.kind === "push" ? "Push posts back" : "Spread a series"}>
          <span className="k-lab">{open.kind === "push" ? "Push this and later posts back" : `Series “${chosen?.name}” · ${chosen?.parts.length} drafts`}</span>
          {open.kind === "push" && (
            <div className="c-chips" role="group" aria-label="By how much">
              {STEPS.map((step) => (
                <button key={step.days} type="button" className={`c-chip${days === step.days ? " on" : ""}`} aria-pressed={days === step.days} onClick={() => setDays(step.days)}>
                  {step.label}
                </button>
              ))}
            </div>
          )}
          <ul className="c-bulk-list">
            {moves.map((move) => (
              <li key={move.slug}>
                <span>{move.title}</span>
                <em>{move.from ? `${when(move.from)} → ${when(move.to)}` : when(move.to)}</em>
              </li>
            ))}
          </ul>
          <span className="c-note">
            {open.kind === "push" ? "Times stay. Undo puts every post back." : "One part a week on your best slot. Undo unschedules them all."}
          </span>
          <div className="c-acts">
            <button
              type="button"
              className="k-btn xs go"
              disabled={busy || moves.length === 0}
              onClick={() => {
                setOpen(null);
                void onMove(moves, text);
              }}
            >
              {open.kind === "push" ? "Push back" : `Schedule all ${moves.length}`}
            </button>
            <button type="button" className="k-btn xs ghost" onClick={() => setOpen(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
