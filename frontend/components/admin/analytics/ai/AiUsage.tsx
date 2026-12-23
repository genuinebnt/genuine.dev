"use client";

import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { usePageContext } from "../../../../hooks/usePageContext";
import { USAGE_RANGES, WHO_WORDS, countText, type StartedBy, type UsageReport, type UsageView } from "../../../../lib/admin/aiUsage";
import { usePhone } from "../../../../lib/phone";
import EmptyState from "../../../ui/EmptyState";
import PullToRefresh from "../../../ui/PullToRefresh";
import ScrollStrip from "../../../ui/ScrollStrip";
import { Switch } from "../../../ui/Switch";
import AnalyticsHead from "../AnalyticsHead";
import AiLog from "./AiLog";
import AiOverview from "./AiOverview";
import { useUsageReport, useUsageView } from "./useAiUsage";

const fnc = { "--c": "var(--fnc)" } as CSSProperties;
const WHO: readonly (StartedBy | null)[] = [null, "owner", "reader", "itself"];
const whoText = (who: StartedBy | null) => (who ? WHO_WORDS[who] : "Everyone");

/** What the page's headline figures say, for a question asked from here. Counts only: no post is named. */
function figuresText({ range, who }: UsageView, data: UsageReport | null): string {
  const shown = `The AI page of Analytics shows the last ${range}${who ? `, only what ${who === "owner" ? "the owner" : who === "reader" ? "readers" : "the site by itself"} started` : ""}.`;
  if (!data) return shown;
  return `${shown} ${data.requests.value} requests, ${data.tokens.sent} tokens sent and ${data.tokens.back} back, ${data.failed.value} did not work.${data.key?.today.limit ? ` Today ${data.key.today.used} of ${data.key.today.limit} requests of the key are used.` : ""}`;
}

/** The AI view of Analytics (docs/redesign/AiUsage.html): what the site asked of a model, as figures and as a log. */
export default function AiUsage() {
  const { view, show } = useUsageView();
  const { data, failed, reload } = useUsageReport(view.range, view.who);
  const [compare, setCompare] = useState(true);
  // Pulling the page down asks for the log's lines again too.
  const [logReloads, setLogReloads] = useState(0);
  const phone = usePhone();
  usePageContext({ id: "ai-usage", label: `AI use, last ${view.range}`, tip: "The range and figures on this page", text: figuresText(view, data), outside: false });

  const log = view.view === "log";
  const ranges = (
    <div className="k-seg mono ax-seg" role="group" aria-label="Range">
      {USAGE_RANGES.map((range) => (
        // A day or an hour picked in the chart may lie outside another range.
        <button key={range} type="button" className={range === view.range ? "on" : ""} aria-pressed={range === view.range} style={fnc} onClick={() => show({ range, day: null, hour: null })}>
          {range}
        </button>
      ))}
    </div>
  );
  const count = (who: StartedBy | null) => (data ? countText(who ? data.started[who] : data.started.owner + data.started.reader + data.started.itself) : "");

  return (
    <PullToRefresh
      onRefresh={() => {
        setLogReloads((times) => times + 1);
        return reload();
      }}
    >
      <div className="k-ly-page aiu">
        <AnalyticsHead
          view="ai"
          aside={
            data?.connected && (
              <div className="k-seg aiu-view" role="group" aria-label="View">
                {(["overview", "log"] as const).map((name) => (
                  <button key={name} type="button" className={name === view.view ? "on" : ""} aria-pressed={name === view.view} style={fnc} onClick={() => show({ view: name })}>
                    {name === "log" ? "Log" : "Overview"}
                  </button>
                ))}
              </div>
            )
          }
        />
        {failed && !data && <EmptyState title="Couldn’t load the figures" text="Retrying every 30 seconds." />}
        {data && !data.connected && (
          <section className="k-pn aiu-none">
            <EmptyState
              title="No model is connected"
              text="Add a key in Settings and every request is counted here from the first one."
              action={
                <Link className="k-btn" href="/admin/settings/ai?tab=models">
                  Add a key in Settings
                </Link>
              }
            />
          </section>
        )}
        {data?.connected && (
          <div className="k-ly-lay aiu-lay" data-view={view.view}>
            <aside className="k-ly-lp" data-panel="left">
              {phone ? (
                <section className="k-pn aiu-narrow" aria-label="Range and who started it">
                  {ranges}
                  <ScrollStrip label="Who started it" selected={view.who}>
                    {WHO.map((who) => (
                      <button key={who ?? "all"} type="button" className={`k-chip${who === view.who ? " on" : ""}`} aria-pressed={who === view.who} style={fnc} onClick={() => show({ who })}>
                        {whoText(who)} <span>{count(who)}</span>
                      </button>
                    ))}
                  </ScrollStrip>
                </section>
              ) : (
                <>
                  <section className="k-pn">
                    <h5 className="k-pnh">
                      <span>Range</span>
                    </h5>
                    {ranges}
                    {!log && (
                      <Switch on={compare} onChange={setCompare}>
                        Compare with previous
                      </Switch>
                    )}
                  </section>
                  <section className="k-pn">
                    <h5 className="k-pnh">
                      <span>Who started it</span>
                    </h5>
                    <div className="aiu-who" role="group" aria-label="Who started it">
                      {WHO.map((who) => (
                        <button key={who ?? "all"} type="button" className={`k-frow${who === view.who ? " on" : ""}`} aria-pressed={who === view.who} style={fnc} onClick={() => show({ who })}>
                          <span>{whoText(who)}</span>
                          <span>{count(who)}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                </>
              )}
              <p className="aiu-note aiu-last">
                Counts what this site sent.{data.key?.provider === "gemini" && " Google’s page also counts tests and other apps on the same Google project."}
              </p>
            </aside>
            {log ? <AiLog view={view} show={show} reloads={logReloads} features={data.rows.feature} /> : <AiOverview data={data} compare={compare} show={show} reload={reload} />}
          </div>
        )}
      </div>
    </PullToRefresh>
  );
}
