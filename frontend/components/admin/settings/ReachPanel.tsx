"use client";

import { useEffect, useMemo, useState } from "react";
import { adminReach, barShares, rowsFor, type Reach, type ReachTab } from "../../../lib/admin/reach";
import { Typeahead } from "../../ui/Typeahead";
import ErrorNote from "../../ui/ErrorNote";
import { RowsWaiting } from "@/components/ui/Skeleton";

const TABS: { id: ReachTab; label: string }[] = [
  { id: "reads", label: "Readable" },
  { id: "planned", label: "Planned writes" },
  { id: "excluded", label: "Left out" },
];

/** Settings → Packs and agents → "What the assistant can reach" (docs/redesign/Refresh46-Assistant-reach.dc.html). */
export default function ReachPanel() {
  const [reach, setReach] = useState<Reach | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<ReachTab>("reads");
  const [query, setQuery] = useState("");

  const load = () => {
    setFailed(false);
    adminReach().then(setReach, () => setFailed(true));
  };
  useEffect(load, []);

  const rows = useMemo(() => (reach ? rowsFor(reach, tab, query) : []), [reach, tab, query]);
  const names = useMemo(() => (reach ? rowsFor(reach, tab, "").map((row) => ({ value: row.name })) : []), [reach, tab]);
  const counts = reach ? { reads: reach.reads.length, planned: reach.planned.length, excluded: reach.excluded.length } : null;
  const shares = reach ? barShares(reach) : [0, 0, 0];

  return (
    <section className="ly-pn set-pn rc">
      <h5 className="ly-pnh">
        <span>What the assistant can reach</span>
      </h5>
      <p className="pk-why">
        <b>Every admin page&rsquo;s endpoint is either readable, planned for a tool, or left out on purpose.</b> Reads need no Allow. A planned write has no
        tool yet. A left-out route is never reachable, and says why.
      </p>
      {failed ? (
        <ErrorNote>
          Couldn&rsquo;t load what the assistant can reach.{" "}
          <button type="button" className="rc-retry" onClick={load}>
            Try again
          </button>
        </ErrorNote>
      ) : (
        <>
          <div className="rc-st">
            <div>
              <b>{counts?.reads ?? "–"}</b>
              <span>readable now</span>
            </div>
            <div>
              <b>{counts?.planned ?? "–"}</b>
              <span>planned writes</span>
            </div>
            <div>
              <b>{counts?.excluded ?? "–"}</b>
              <span>left out, with reasons</span>
            </div>
          </div>
          <div className="rc-bar" aria-hidden="true">
            <i style={{ width: `${shares[0]}%`, background: "var(--grn)" }} />
            <i style={{ width: `${shares[1]}%`, background: "var(--vio)" }} />
            <i style={{ width: `${shares[2]}%`, background: "var(--dim)" }} />
          </div>
          <div className="rc-tb">
            <div className="rc-tabs" role="tablist">
              {TABS.map(({ id, label }) => (
                <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
                  {label} {counts?.[id] ?? ""}
                </button>
              ))}
            </div>
            <Typeahead listsMatches className="k-inp rc-in" aria-label="Search by name or path" placeholder="Search by name or path" value={query} onChange={setQuery} items={names} recentScope="assistant-reach" />
          </div>
          <div className="rc-ls">
            <div className="rc-r th">
              <span>{tab === "reads" ? "Name" : "Route"}</span>
              <span>{tab === "reads" ? "What it returns" : tab === "planned" ? "What it will do" : "Why it is left out"}</span>
              <span />
            </div>
            {!reach && <div className="rc-none"><RowsWaiting of="the list" count={6} height={14} /></div>}
            {reach && rows.length === 0 && <p className="rc-none">{query ? `Nothing matches “${query}”.` : "Nothing here."}</p>}
            {rows.map((row) => (
              <div className="rc-r" key={row.key}>
                <b>{row.name}</b>
                <span>{row.words}</span>
                <span className="tp" style={{ ["--c" as string]: row.chipColour }}>
                  {row.chip}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
