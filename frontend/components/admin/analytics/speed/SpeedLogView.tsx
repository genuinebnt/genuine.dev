"use client";

import { useCallback } from "react";
import { FELT, PART, WHOLE_LOG, countryName, fetchSpeedLog, lineNote, msText, type Shown, type SpeedLine, type SpeedView } from "../../../../lib/admin/speed";
import LogPanel, { LogChips } from "../LogPanel";
import Segments from "../Segments";
import { useLogLines } from "../figuresHooks";
import { PartsBar, PartsKey } from "./PartsBar";
import SpeedLogDetail from "./SpeedLogDetail";

export const SHOWN: Record<Shown, string> = { all: "All", not_fast: "Not fast", slow: "Slow" };

function useLog({ range, who, device, page, country, shown, heldUpBy }: SpeedView, reloads: number) {
  const ask = useCallback(
    (after: SpeedLine | undefined, signal?: AbortSignal) => fetchSpeedLog({ range, who, device, page, country }, { shown, heldUpBy }, after?.id, signal),
    [range, who, device, page, country, shown, heldUpBy],
  );
  return useLogLines(ask, reloads);
}

/** The log: a line for each opened page, narrowed from the page's address, and every step of the picked one beside it. */
export default function SpeedLogView({ view, show, reloads }: { view: SpeedView; show: (change: Partial<SpeedView>) => void; reloads: number }) {
  const log = useLog(view, reloads);
  return (
    <LogPanel
      title="Opened pages"
      log={log}
      filters={
        <div className="aiu-ctl">
          <Segments label="Show" names={SHOWN} value={view.shown} onChange={(shown) => show({ shown })} />
          <Narrowed view={view} show={show} lines={log.log?.lines ?? []} />
        </div>
      }
      legend={<PartsKey />}
      onShowEverything={() => show({ ...WHOLE_LOG, who: null, device: null })}
      lineClass="spd-lr"
      length={(line) => line.total}
      line={(line, longest) => <LineParts line={line} longest={longest} />}
      pickHint="Pick a line to see each step of it."
      detail={(line) => <SpeedLogDetail line={line} />}
    />
  );
}

/** What a row of the overview narrowed the log to, each with a way to take it off. */
function Narrowed({ view, show, lines }: { view: SpeedView; show: (change: Partial<SpeedView>) => void; lines: SpeedLine[] }) {
  const chips: { label: string; take: Partial<SpeedView> }[] = [];
  // Every line left is of the one page, so the first says what it is called.
  if (view.page !== null) chips.push({ label: lines[0]?.page ?? view.page, take: { page: null } });
  if (view.country !== null) chips.push({ label: countryName(view.country), take: { country: null } });
  if (view.heldUpBy) chips.push({ label: `Held up by ${PART[view.heldUpBy].inWords}`, take: { heldUpBy: null } });
  return <LogChips chips={chips} onTake={show} />;
}

const TONE = { fast: "good", fine: "soft", slow: "bad" } as const;

function LineParts({ line, longest }: { line: SpeedLine; longest: number }) {
  return (
    <>
      <span className="aiu-what">
        <b>{line.page}</b>
        <small>{lineNote(line)}</small>
      </span>
      <PartsBar parts={line.parts} top={longest} thin />
      <span className="spd-total">{msText(line.total)}</span>
      <span className="aiu-res spd-res" data-tone={TONE[line.felt]}>
        {line.felt === "fast" ? FELT.fast.name : PART[line.held_up_by].name}
      </span>
    </>
  );
}
