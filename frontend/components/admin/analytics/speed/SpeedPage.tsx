"use client";

import { choicesOf, usePageList } from "@/lib/actions/lists";
import { useCallback, useState, type CSSProperties } from "react";
import { usePageContext } from "../../../../hooks/usePageContext";
import { RANGES, countText, type Range } from "../../../../lib/admin/figures";
import { WHOLE_LOG, fetchSpeed, msText, partsAt, readSpeedView, speedViewHref, totalOf, type Device, type OpenedBy, type SpeedReport, type SpeedView } from "../../../../lib/admin/speed";
import { usePhone } from "../../../../lib/phone";
import EmptyState from "../../../ui/EmptyState";
import PullToRefresh from "../../../ui/PullToRefresh";
import ScrollStrip from "../../../ui/ScrollStrip";
import { Switch } from "../../../ui/Switch";
import AnalyticsHead from "../AnalyticsHead";
import Panel from "../Panel";
import Segments from "../Segments";
import { useAddressView, useFigures } from "../figuresHooks";
import SpeedLogView, { SHOWN } from "./SpeedLogView";
import SpeedOverview from "./SpeedOverview";
import { FestivalLayer } from "../../../FestivalLayer";
import { ColumnsWaiting } from "@/components/ui/Skeleton";

const fnc = { "--c": "var(--fnc)" } as CSSProperties;
const VIEWS: Record<SpeedView["view"], string> = { overview: "Overview", log: "Log" };
const RANGE_NAMES = Object.fromEntries(RANGES.map((range) => [range, range])) as Record<Range, string>;
const WHO: { who: OpenedBy | null; name: string; key: keyof SpeedReport["opened"] }[] = [
  { who: null, name: "Everyone", key: "everyone" },
  { who: "owner", name: "You", key: "owner" },
  { who: "readers", name: "Readers", key: "readers" },
];
const DEVICES: Record<Device | "all", string> = { all: "All", phone: "Phone", computer: "Computer" };

/** What the page says at a glance, for a question asked from here. Times only: no address is named. */
function figuresText({ range, who, device }: SpeedView, data: SpeedReport | null): string {
  const shown = `The Speed page of Analytics shows how long opened pages took in the last ${range}${who ? `, only those ${who === "owner" ? "the owner" : "readers"} opened` : ""}${device ? `, only on a ${device}` : ""}.`;
  if (!data) return shown;
  const { fast, fine, slow, held_up } = data.felt;
  const half = (name: string, parts: SpeedReport["where_it_goes"]["first"]) => {
    const usual = partsAt(parts, "p50");
    return usual ? ` ${name}: ${msText(totalOf(usual))} at p50, of it ${msText(usual.network + usual.connecting)} network, ${msText(usual.server + usual.database)} server and database.` : "";
  };
  return `${shown} ${fast} felt fast, ${fine} fine and ${slow} slow.${half("First page", data.where_it_goes.first)}${half("Next page", data.where_it_goes.next)}${held_up[0] ? ` What held up most of the others: ${held_up[0].part}.` : ""}`;
}

/** The Speed view of Analytics (docs/redesign/SpeedPage.html): what people felt, what held them up, and every opened page. */
export default function SpeedPage() {
  const { view, show } = useAddressView(readSpeedView, speedViewHref);
  const { range, who, device, page, country } = view;
  const ask = useCallback((signal: AbortSignal) => fetchSpeed({ range, who, device, page, country }, signal), [range, who, device, page, country]);
  const { data, failed, reload } = useFigures(ask);
  const [compare, setCompare] = useState(true);
  // Pulling the page down asks for the log's lines again too.
  const [logReloads, setLogReloads] = useState(0);
  const phone = usePhone();
  usePageContext({ id: "speed", label: `Speed, last ${range}`, tip: "The range and figures on this page", text: figuresText(view, data), outside: false });

  const log = view.view === "log";
  const opened = data !== null && data.first_at !== null;
  usePageList(
    data && opened
      ? {
          id: "speed",
          label: "opened pages",
          filters: [
            { id: "view", label: "View", value: view.view, cleared: "overview", choices: choicesOf(VIEWS), set: (value) => show({ ...WHOLE_LOG, view: value as SpeedView["view"] }) },
            { id: "range", label: "Range", value: range, cleared: range, choices: choicesOf(RANGE_NAMES), set: (value) => show({ range: value as Range }) },
            { id: "who", label: "Who opened it", value: who ?? "everyone", cleared: "everyone", choices: WHO.map((group) => ({ value: group.who ?? "everyone", label: group.name })), set: (value) => show({ who: value === "everyone" ? null : (value as OpenedBy) }) },
            { id: "device", label: "Device", value: device ?? "all", cleared: "all", choices: choicesOf(DEVICES), set: (value) => show({ device: value === "all" ? null : (value as Device) }) },
            ...(log ? [{ id: "felt", label: "Show", value: view.shown, cleared: "all", choices: choicesOf(SHOWN), set: (value: string) => show({ shown: value as SpeedView["shown"] }) }] : []),
          ],
          rows: [],
          total: data.opened.everyone,
        }
      : null,
  );
  const ranges = <Segments className="mono ax-seg" label="Range" names={RANGE_NAMES} value={range} onChange={(next) => show({ range: next })} />;
  const count = (key: keyof SpeedReport["opened"]) => (data ? countText(data.opened[key]) : "");

  return (
    <PullToRefresh
      onRefresh={() => {
        setLogReloads((times) => times + 1);
        return reload();
      }}
    >
      <div className="ly-page aiu spd">
        <AnalyticsHead view="speed" aside={opened && <Segments className="aiu-view" label="View" names={VIEWS} value={view.view} onChange={(next) => show({ ...WHOLE_LOG, view: next })} />} />
        {failed && !data && <EmptyState failed title="Couldn’t load the figures" text="Retrying every 30 seconds." />}
        {!data && !failed && <ColumnsWaiting of="the figures" right />}
        {data && !opened && (
          <section className="ly-pn aiu-none">
            <EmptyState title="No page was opened yet" query="page_opens" text="Every page you or a reader opens is timed from the first one. Open one and come back." />
          </section>
        )}
        {data && opened && (
          <div className="ly-lay aiu-lay" data-view={view.view}>
            <aside className="ly-lp" data-panel="left">
              {phone ? (
                <section className="ly-pn aiu-narrow" aria-label="Range and who opened it">
                  {ranges}
                  <ScrollStrip label="Who opened it, and on what" selected={`${who} ${device}`}>
                    {WHO.map((group) => (
                      <button key={group.key} type="button" className={`k-chip${group.who === who ? " on" : ""}`} aria-pressed={group.who === who} style={fnc} onClick={() => show({ who: group.who })}>
                        {group.name} <span>{count(group.key)}</span>
                      </button>
                    ))}
                    {(["phone", "computer"] as const).map((name) => (
                      <button key={name} type="button" className={`k-chip${name === device ? " on" : ""}`} aria-pressed={name === device} style={fnc} onClick={() => show({ device: name === device ? null : name })}>
                        {DEVICES[name]}
                      </button>
                    ))}
                  </ScrollStrip>
                </section>
              ) : (
                <>
                  <Panel title="Range">
                    {ranges}
                    {!log && (
                      <Switch on={compare} onChange={setCompare}>
                        Compare with previous
                      </Switch>
                    )}
                  </Panel>
                  <Panel title="Who opened it">
                    <div className="aiu-who" role="group" aria-label="Who opened it">
                      {WHO.map((group) => (
                        <button key={group.key} type="button" className={`k-frow${group.who === who ? " on" : ""}`} aria-pressed={group.who === who} style={fnc} onClick={() => show({ who: group.who })}>
                          <span>{group.name}</span>
                          <span>{count(group.key)}</span>
                        </button>
                      ))}
                    </div>
                  </Panel>
                  <Panel title="On">
                    <Segments className="ax-seg" label="Device" names={DEVICES} value={device ?? "all"} onChange={(next) => show({ device: next === "all" ? null : next })} />
                  </Panel>
                </>
              )}
              <p className="aiu-note aiu-last">Kept without anything that says who a reader is.</p>
              <FestivalLayer />
            </aside>
            {log ? <SpeedLogView view={view} show={show} reloads={logReloads} /> : <SpeedOverview data={data} compare={compare} show={show} reload={reload} />}
          </div>
        )}
      </div>
    </PullToRefresh>
  );
}
