"use client";

import { useEffect, useState } from "react";
import type { AgentAction } from "../../../lib/agent/actions";
import { ago, greeting, greetingName, welcomeLine } from "../../../lib/agent/welcome";
import { formatDay } from "../../../lib/dates";
import { fetchSiteProfile } from "../../../lib/siteProfile";
import { FestivalLayer } from "../../FestivalLayer";
import { useAssistantThread } from "./AssistantProvider";
import { Icon, Spark } from "./icons";
import { useRecentThreads } from "./useRecentThreads";

const TONES = ["var(--vio)", "var(--grn)", "var(--warn)"];

/**
 * The empty assistant pane: a greeting, three starters for the page it is beside, and the last conversations (option A, chosen
 * 2026-12-22). A starter with a sentence to finish fills the box; any other is sent.
 */
export default function Welcome({ pathname, starters, choose }: { pathname: string; starters: AgentAction[]; choose: (action: AgentAction) => void }) {
  const { openThread, busy } = useAssistantThread();
  const recent = useRecentThreads(2);
  const [name, setName] = useState<string | null>(null);
  // The hour and the time since are read after mounting, so the server's clock never shows through.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    void fetchSiteProfile().then((profile) => setName(greetingName(profile.brand)));
  }, []);

  return (
    <div className="ag-wl">
      <span className="orb">
        <Spark size={26} />
      </span>
      <h4>{now ? `${greeting(now.getHours())}${name ? `, ${name}` : ""}` : "Hello"}</h4>
      <p>{welcomeLine(pathname)}</p>
      <div className="cards">
        {starters.map((action, index) => (
          <button key={action.id} type="button" className="card" disabled={busy} style={{ ["--i" as string]: index + 2, ["--c" as string]: TONES[index % TONES.length] }} onClick={() => choose(action)}>
            <span className="g">
              <Icon name={action.icon} size={16} />
            </span>
            <span className="t">
              <b>{action.label}</b>
              <small>{action.hint}</small>
            </span>
          </button>
        ))}
      </div>
      {recent.length > 0 && (
        <div className="rec" style={{ ["--i" as string]: 5 }}>
          <span className="lab">Recent</span>
          {recent.map((row) => (
            <button key={row.id} type="button" disabled={busy} onClick={() => void openThread(row.id).catch(() => undefined)}>
              <span className="nm">{row.title}</span>
              <span className="at">{(now && ago(row.updated_at, now.getTime())) ?? formatDay(row.updated_at, { local: true })}</span>
            </button>
          ))}
        </div>
      )}
      <FestivalLayer />
    </div>
  );
}
