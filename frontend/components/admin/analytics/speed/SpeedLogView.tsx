"use client";

import { useCallback, useState, type CSSProperties } from "react";
import { dayHeading } from "../../../../lib/admin/figures";
import { FELT, PART, WHOLE_LOG, countryName, fetchSpeedLog, lineNote, msText, type Shown, type SpeedLine, type SpeedView } from "../../../../lib/admin/speed";
import { formatTime } from "../../../../lib/dates";
import EmptyState from "../../../ui/EmptyState";
import Panel from "../Panel";
import PickedLine from "../PickedLine";
import Segments from "../Segments";
import { useLogLines } from "../figuresHooks";
import { PartsBar, PartsKey } from "./PartsBar";
import SpeedLogDetail from "./SpeedLogDetail";

const fnc = { "--c": "var(--fnc)" } as CSSProperties;
const SHOWN: Record<Shown, string> = { all: "All", not_fast: "Not fast", slow: "Slow" };

function useLog({ range, who, device, page, country, shown, heldUpBy }: SpeedView, reloads: number) {
  const ask = useCallback(
    (after: SpeedLine | undefined, signal?: AbortSignal) => fetchSpeedLog({ range, who, device, page, country }, { shown, heldUpBy }, after?.id, signal),
    [range, who, device, page, country, shown, heldUpBy],
  );
  return useLogLines(ask, reloads);
}

/** The log: a line for each opened page, narrowed from the page's address, and every step of the picked one beside it. */
export default function SpeedLogView({ view, show, reloads }: { view: SpeedView; show: (change: Partial<SpeedView>) => void; reloads: number }) {
  const { log, error, older, loadingOlder } = useLog(view, reloads);
  const [picked, setPicked] = useState<number | null>(null);
  const line = log?.lines.find((each) => each.id === picked) ?? null;

  return (
    <>
      <div className="k-ly-cp" data-panel-main>
        <Panel title="Opened pages" note="newest first" className="aiu-log">
          <div className="aiu-ctl">
            <Segments label="Show" names={SHOWN} value={view.shown} onChange={(shown) => show({ shown })} />
            <Narrowed view={view} show={show} lines={log?.lines ?? []} />
          </div>
          {error && (
            <p className="k-help err" role="alert">
              {error}
            </p>
          )}
          {log && log.lines.length > 0 && (
            <>
              <PartsKey />
              <Lines lines={log.lines} picked={picked} onPick={setPicked} />
            </>
          )}
          {log && log.lines.length === 0 && !error && (
            <EmptyState
              title="Nothing matches"
              text="Take a filter away, or pick a longer range."
              action={
                <button type="button" className="k-btn" onClick={() => show({ ...WHOLE_LOG, who: null, device: null })}>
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
      <PickedLine
        title={line ? `${formatTime(line.at, { local: true })}, ${dayHeading(line.at, new Date())}` : ""}
        empty="Pick a line to see each step of it."
        onClose={() => setPicked(null)}
      >
        {line && <SpeedLogDetail line={line} />}
      </PickedLine>
    </>
  );
}

/** What a row of the overview narrowed the log to, each with a way to take it off. */
function Narrowed({ view, show, lines }: { view: SpeedView; show: (change: Partial<SpeedView>) => void; lines: SpeedLine[] }) {
  const chips: { label: string; take: Partial<SpeedView> }[] = [];
  // Every line left is of the one page, so the first says what it is called.
  if (view.page !== null) chips.push({ label: lines[0]?.page ?? view.page, take: { page: null } });
  if (view.country !== null) chips.push({ label: countryName(view.country), take: { country: null } });
  if (view.heldUpBy) chips.push({ label: `Held up by ${PART[view.heldUpBy].inWords}`, take: { heldUpBy: null } });
  return chips.map((chip) => (
    <button key={chip.label} type="button" className="k-chip on" style={fnc} aria-label={`Take away ${chip.label}`} onClick={() => show(chip.take)}>
      {chip.label}
      <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M4 4l8 8M12 4l-8 8" />
      </svg>
    </button>
  ));
}

const TONE = { fast: "good", fine: "soft", slow: "bad" } as const;

function Lines({ lines, picked, onPick }: { lines: SpeedLine[]; picked: number | null; onPick: (id: number) => void }) {
  const now = new Date();
  const top = Math.max(1, ...lines.map((line) => line.total));
  return (
    <div className="aiu-lines">
      {lines.map((line, index) => {
        const heading = dayHeading(line.at, now);
        return [
          (index === 0 || heading !== dayHeading(lines[index - 1].at, now)) && (
            <h6 key={`day ${heading}`} className="aiu-day">
              {heading}
            </h6>
          ),
          <button key={line.id} type="button" className="aiu-lr spd-lr" aria-pressed={line.id === picked} onClick={() => onPick(line.id)}>
            <time dateTime={line.at}>{formatTime(line.at, { local: true })}</time>
            <span className="aiu-what">
              <b>{line.page}</b>
              <small>{lineNote(line)}</small>
            </span>
            <PartsBar parts={line.parts} top={top} thin />
            <span className="spd-total">{msText(line.total)}</span>
            <span className="aiu-res spd-res" data-tone={TONE[line.felt]}>
              {line.felt === "fast" ? FELT.fast.name : PART[line.held_up_by].name}
            </span>
          </button>,
        ];
      })}
    </div>
  );
}
