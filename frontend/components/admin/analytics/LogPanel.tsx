"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { dayHeading } from "../../../lib/admin/figures";
import { formatTime } from "../../../lib/dates";
import CloseIcon from "../../ui/CloseIcon";
import EmptyState from "../../ui/EmptyState";
import Panel from "./Panel";
import PickedLine from "./PickedLine";
import type { LogLines } from "./figuresHooks";
import ErrorNote from "../../ui/ErrorNote";

const fnc = { "--c": "var(--fnc)" } as CSSProperties;

interface Props<Line> {
  title: string;
  log: LogLines<Line>;
  /** What narrows the log, over its lines. */
  filters: ReactNode;
  /** What the marks in the lines stand for; only with lines to read it by. */
  legend?: ReactNode;
  onShowEverything: () => void;
  lineClass?: string;
  /** A line after its time of day. */
  line: (line: Line, longest: number) => ReactNode;
  /** How long a line's bar is, where lines have one. */
  length?: (line: Line) => number;
  /** Said beside the lines while none is picked. */
  pickHint: string;
  detail: (line: Line) => ReactNode;
}

/** A log of the figures pages: a line for each thing that happened under the day it happened on, and what the picked one was made of. */
export default function LogPanel<Line extends { id: number; at: string }>({ title, log: { log, error, older, loadingOlder }, filters, legend, onShowEverything, lineClass, line, length, pickHint, detail }: Props<Line>) {
  const [pickedId, setPickedId] = useState<number | null>(null);
  const lines = log?.lines ?? [];
  const picked = lines.find((each) => each.id === pickedId) ?? null;
  const now = new Date();
  const longest = Math.max(1, ...(length ? lines.map(length) : []));

  return (
    <>
      <div className="ly-cp" data-panel-main>
        <Panel title={title} note="newest first" className="aiu-log">
          {filters}
          {error && (
            <ErrorNote>
              {error}
            </ErrorNote>
          )}
          {lines.length > 0 && (
            <>
              {legend}
              <div className="aiu-lines">
                {lines.map((each, index) => {
                  const heading = dayHeading(each.at, now);
                  return [
                    (index === 0 || heading !== dayHeading(lines[index - 1].at, now)) && (
                      <h6 key={`day ${heading}`} className="aiu-day">
                        {heading}
                      </h6>
                    ),
                    <button key={each.id} type="button" className={lineClass ? `aiu-lr ${lineClass}` : "aiu-lr"} aria-pressed={each.id === pickedId} onClick={() => setPickedId(each.id)}>
                      <time dateTime={each.at}>{formatTime(each.at, { local: true })}</time>
                      {line(each, longest)}
                    </button>,
                  ];
                })}
              </div>
            </>
          )}
          {log && lines.length === 0 && !error && (
            <EmptyState
              title="Nothing matches"
              text="Take a filter away, or pick a longer range."
              action={
                <button type="button" className="k-btn" onClick={onShowEverything}>
                  Show everything
                </button>
              }
            />
          )}
          {log?.more && (
            <button type="button" className="aiu-lk aiu-older" disabled={loadingOlder} aria-busy={loadingOlder} onClick={() => void older()}>
              {loadingOlder ? "Loading…" : "Show older"}
            </button>
          )}
        </Panel>
      </div>
      <PickedLine title={picked ? `${formatTime(picked.at, { local: true })}, ${dayHeading(picked.at, now)}` : ""} empty={pickHint} onClose={() => setPickedId(null)}>
        {picked && detail(picked)}
      </PickedLine>
    </>
  );
}

/** What narrowed the log, a chip each, with a way to take it off. */
export function LogChips<Change>({ chips, onTake }: { chips: { label: string; take: Change }[]; onTake: (take: Change) => void }) {
  return chips.map((chip) => (
    <button key={chip.label} type="button" className="k-chip on" style={fnc} aria-label={`Take away ${chip.label}`} onClick={() => onTake(chip.take)}>
      {chip.label}
      <CloseIcon size={12} />
    </button>
  ));
}
