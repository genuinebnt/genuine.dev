"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { carried, countText } from "../../../../lib/admin/figures";
import {
  FELT,
  GOAL_MS,
  PART,
  PERCENTILES,
  WHOLE_LOG,
  changeText,
  countryName,
  msText,
  partsAt,
  rowName,
  totalOf,
  withoutNetwork,
  type Felt,
  type Percentile,
  type RowGroup,
  type SpeedReport,
  type SpeedRow,
  type SpeedTile,
  type SpeedView,
} from "../../../../lib/admin/speed";
import { DAY_MS } from "../../../../lib/dates";
import type { Parts } from "../../../../lib/speed/visit";
import Panel from "../Panel";
import Segments from "../Segments";
import WorthDoing from "../WorthDoing";
import { Kpi } from "../charts";
import { KeyItem, PartsBar, PartsKey } from "./PartsBar";
import SpeedChart from "./SpeedChart";
import SpeedNow from "./SpeedNow";
import { FestivalLayer } from "../../../FestivalLayer";

const PERCENTILE_NAMES = Object.fromEntries(PERCENTILES.map((name) => [name, name])) as Record<Percentile, string>;
/** The overview: what people felt, where the time goes, what is worth doing, and which pages are slowest. */
export default function SpeedOverview({ data, compare, show, reload }: { data: SpeedReport; compare: boolean; show: (change: Partial<SpeedView>) => void; reload: () => Promise<void> }) {
  const [percentile, setPercentile] = useState<Percentile>("p50");
  const openLog = (narrow: Partial<SpeedView>) => show({ ...WHOLE_LOG, ...narrow, view: "log" });
  return (
    <>
      <div className="ly-cp" data-panel-main>
        <WhatPeopleFelt data={data} openLog={openLog} />
        <WhereItGoes data={data} percentile={percentile} onPercentile={setPercentile} />
        <WorthDoing
          surface="speed"
          className="spd-do"
          empty={isNew(data) ? "Nothing to point out yet. It needs a few days of visits to know what is usual." : "Nothing to point out right now."}
          reload={reload}
        />
        <div className="ax-kpis spd-tiles">
          <Tile label="Network" tile={data.tiles.network} color={PART.network.color} compare={compare} />
          <Tile label="Server" tile={data.tiles.server} color={PART.server.color} compare={compare} />
          <Tile label="Database" tile={data.tiles.database} color={PART.database.color} compare={compare} />
          <Tile label="Drawing" tile={data.tiles.drawing} color={PART.drawing.color} compare={compare} />
        </div>
        <SpeedChart data={data} percentile={percentile} />
        <SlowestFirst data={data} percentile={percentile} openLog={openLog} />
      </div>
      <aside className="ly-rp" data-panel="right">
        <SpeedNow />
        <OneTrip trips={data.trips} />
        <FestivalLayer />
      </aside>
    </>
  );
}

const FEW_DAYS_MS = 3 * DAY_MS;
const isNew = (data: SpeedReport) => data.first_at === null || Date.now() - Date.parse(data.first_at) < FEW_DAYS_MS;

const percent = (part: number, whole: number) => Math.round((part / whole) * 100);

function WhatPeopleFelt({ data, openLog }: { data: SpeedReport; openLog: (narrow: Partial<SpeedView>) => void }) {
  const { fast, fine, slow, held_up } = data.felt;
  const all = fast + fine + slow;
  if (all === 0)
    return (
      <Panel title="What people felt" className="spd-felt">
        <p>No page was opened in this range.</p>
      </Panel>
    );
  const others = fine + slow;
  const groups = (["fast", "fine", "slow"] as Felt[]).map((felt) => ({ ...FELT[felt], visits: data.felt[felt as "fast"], share: percent(data.felt[felt as "fast"], all) }));
  return (
    <Panel title="What people felt" note="tap to usable page" className="spd-felt">
      <p className="spd-say big">
        <b>{groups[0].share}% of pages felt fast.</b>
        {held_up[0] && ` When one did not, it was mostly ${PART[held_up[0].part].inWords}.`}
      </p>
      <span className="spd-bar" role="img" aria-label={groups.map((group) => `${group.name} ${group.share}%`).join(", ")}>
        {groups
          .filter((group) => group.visits > 0)
          .map((group) => (
            <i key={group.name} style={{ "--c": group.color, "--w": `${(group.visits / all) * 100}%` } as CSSProperties}>
              <span>{group.share}%</span>
            </i>
          ))}
      </span>
      <div className="spd-keys">
        {groups.map((group) => (
          <KeyItem key={group.name} color={group.color} name={`${group.name}, ${countText(group.visits)}`} />
        ))}
      </div>
      <div className="spd-two">
        {others > 0 && (
          <div className="spd-held">
            <h6>What held up the other {countText(others)}</h6>
            {held_up.map(({ part, visits }) => (
              <button key={part} type="button" className="aiu-mt" style={{ "--c": PART[part].color } as CSSProperties} aria-label={`${PART[part].name}, ${percent(visits, others)}%. See them in the log`} onClick={() => openLog({ heldUpBy: part })}>
                <Meter name={PART[part].name} value={`${percent(visits, others)}%`} share={(visits / held_up[0].visits) * 100} />
              </button>
            ))}
          </div>
        )}
        <OnceOpen data={data} />
      </div>
    </Panel>
  );
}

function OnceOpen({ data }: { data: SpeedReport }) {
  const { press_ms, frames_kept, shift } = data.once_open;
  return (
    <div>
      <h6>Once it was open</h6>
      <div className="ly-kv">
        <div>
          <span>A press answers in</span>
          <b>{msText(press_ms)}</b>
        </div>
        <div>
          <span>Scrolling keeps up</span>
          <b>{frames_kept === null ? "–" : `${Math.round(frames_kept * 100)}%`}</b>
        </div>
        <div>
          <span>Things jumping about</span>
          <b>{shift === null ? "–" : shift.toFixed(2)}</b>
        </div>
      </div>
    </div>
  );
}

function Meter({ name, value, share }: { name: string; value: string; share: number }) {
  return (
    <>
      <span className="spd-mt">
        <span>{name}</span>
        <b>{value}</b>
      </span>
      <s>
        <i style={{ inlineSize: `${share}%` }} />
      </s>
    </>
  );
}

function WhereItGoes({ data, percentile, onPercentile }: { data: SpeedReport; percentile: Percentile; onPercentile: (percentile: Percentile) => void }) {
  const first = partsAt(data.where_it_goes.first, percentile);
  const next = partsAt(data.where_it_goes.next, percentile);
  const top = Math.max(1, ...[first, next].map((parts) => (parts ? totalOf(parts) : 0)));
  const row = (name: string, note: string, parts: Parts | null): ReactNode => (
    <div>
      <b>
        {name}
        <small>{note}</small>
      </b>
      {parts ? <PartsBar numbered parts={parts} top={top} /> : <span className="spd-none">none opened</span>}
      <u>{parts ? msText(totalOf(parts)) : "–"}</u>
    </div>
  );
  const rest = next && withoutNetwork(next);
  return (
    <Panel title="Where the time goes" aside={<Segments label="Percentile" names={PERCENTILE_NAMES} value={percentile} onChange={onPercentile} />} className="spd-where">
      <div className="spd-rows">
        {row("First page", "arriving at the site", first)}
        {row("Next page", "once it is open", next)}
      </div>
      <PartsKey />
      {rest !== null && (
        <p className="spd-say">
          Moving to the next page, everything but the network takes <b>{msText(rest)}</b>. {rest <= GOAL_MS ? `That is inside the goal of ${GOAL_MS} ms.` : `The goal is ${GOAL_MS} ms.`}
        </p>
      )}
    </Panel>
  );
}

function Tile({ label, tile, color, compare }: { label: string; tile: SpeedTile; color: string; compare: boolean }) {
  const change = compare ? changeText(tile.usual, tile.previous) : null;
  return (
    <Kpi
      label={label}
      value={
        <>
          {msText(tile.usual)}
          {change && <span className="aiu-delta">{change}</span>}
        </>
      }
      spark={carried(tile.spark)}
      color={color}
      note={tile.slow === null ? "nothing was timed" : `1 in 20: ${msText(tile.slow)} or more`}
    />
  );
}

const GROUPS: Record<RowGroup, string> = { page: "Page", country: "Country", device: "Device" };

/** The part of the log a row of the table stands for. */
const rowFilter = (group: RowGroup, key: string): Partial<SpeedView> => (group === "device" ? { device: key as SpeedView["device"] } : { [group]: key });

function SlowestFirst({ data, percentile, openLog }: { data: SpeedReport; percentile: Percentile; openLog: (narrow: Partial<SpeedView>) => void }) {
  const [group, setGroup] = useState<RowGroup>("page");
  const rows = data.rows[group]
    .flatMap((row) => {
      const parts = partsAt(row.parts, percentile);
      return parts ? [{ row, parts, total: totalOf(parts) }] : [];
    })
    .sort((a, b) => b.total - a.total);
  const top = Math.max(1, ...rows.map(({ total }) => total));
  const label = (row: SpeedRow, total: number) => `${rowName(group, row)}: opened ${countText(row.visits)} times, ${msText(total)} at ${percentile}, 1 in 20 takes ${msText(row.slow)}. Open in the log`;
  return (
    <Panel title="Slowest first" className="spd-slowest">
      <div className="aiu-ctl">
        <Segments label="Group by" names={GROUPS} value={group} onChange={setGroup} />
      </div>
      {rows.length === 0 ? (
        <p>No page was opened in this range.</p>
      ) : (
        <div className="aiu-tb">
          <div className="aiu-tr spd-tr head" aria-hidden="true">
            <span>{GROUPS[group]}</span>
            <span>Opened</span>
            <span />
            <span>{percentile}</span>
            <span>1 in 20</span>
          </div>
          {rows.map(({ row, parts, total }) => (
            <button key={row.key} type="button" className="aiu-tr spd-tr" aria-label={label(row, total)} onClick={() => openLog(rowFilter(group, row.key))}>
              <b>{rowName(group, row)}</b>
              <span>{countText(row.visits)}</span>
              <PartsBar parts={parts} top={top} thin />
              <span>{msText(total)}</span>
              <span data-before="1 in 20 takes ">{msText(row.slow)}</span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

function OneTrip({ trips }: { trips: SpeedReport["trips"] }) {
  if (trips.length === 0) return null;
  return (
    <Panel title="One trip to the server" note="p50" className="spd-trip">
      <div className="aiu-mt" style={{ "--c": PART.network.color } as CSSProperties}>
        {trips.map(({ country, ms }) => (
          <Meter key={country} name={countryName(country)} value={msText(ms)} share={(ms / trips[0].ms) * 100} />
        ))}
      </div>
    </Panel>
  );
}

