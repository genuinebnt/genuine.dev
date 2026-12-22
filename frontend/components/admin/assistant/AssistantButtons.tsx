"use client";

import { usePathname } from "next/navigation";
import { useCallback, useRef } from "react";
import { useAssistantOn } from "../../../lib/agent/available";
import { dockAvailable, toggleDock, useDockOpen } from "../../../lib/agent/dock";
import { setTrayOpen, useJobs, useTrayOpen } from "../../../lib/agent/jobsStore";
import { useSilence } from "../../../hooks/useSilence";
import { emptyView } from "../../../lib/agent/reducer";
import { tabState } from "../../../lib/agent/stall";
import { usePhone } from "../../../lib/phone";
import IconButton from "../../ui/IconButton";
import { useAssistantThread } from "./AssistantProvider";
import JobsTray from "./JobsTray";

/**
 * The owner's two assistant buttons in the header (docs/redesign board 16): the jobs tray, badged with how many runs are going,
 * and the assistant itself, badged with how many changes wait for an answer. Nothing shows until the assistant is switched on.
 * The public header passes `tray={false}`: runs are an admin matter, only the assistant button goes with the owner onto the site (board 43).
 */
/** The ring on the launcher: what the run is doing, so the owner need not open the panel to know (AGENT-PLAN §53). */
const RING: Record<string, string> = { Working: " ring-working", Stalled: " ring-stalled", "Needs you": " ring-needs" };

export default function AssistantButtons({ tray: withTray = true }: { tray?: boolean }) {
  const pathname = usePathname();
  const on = useAssistantOn();
  const docked = useDockOpen();
  const { jobs, failed, loaded } = useJobs();
  const tray = useTrayOpen();
  const phone = usePhone();
  const anchor = useRef<HTMLSpanElement>(null);
  const { turns } = useAssistantThread();
  const last = turns.findLast((turn) => turn.role === "bot");
  const view = last?.role === "bot" ? last.view : emptyView;
  const state = tabState(view, useSilence(view));

  const close = useCallback(() => {
    setTrayOpen(false);
  }, []);

  if (!on) return null;
  const running = jobs.running.length;
  const waiting = jobs.needs_you.length;
  const onAssistantPage = !dockAvailable(pathname) && pathname.startsWith("/admin/assistant");

  return (
    <>
      {withTray && (
        <span ref={anchor} className="ag-anchor">
          <IconButton
            label={running > 0 ? `Assistant jobs, ${running} running` : "Assistant jobs"}
            className="ag-jobs"
            open={tray}
            onClick={() => setTrayOpen(!tray)}
          >
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="M2.5 4h11M2.5 8h7M2.5 12h4" />
            </svg>
            {running > 0 && <span className="ag-badge run">{running}</span>}
          </IconButton>
          {tray && !phone && <JobsTray jobs={jobs} failed={failed} loaded={loaded} onClose={close} anchor={anchor} />}
        </span>
      )}
      {(dockAvailable(pathname) || onAssistantPage) && (
        <IconButton
          label={waiting > 0 ? `Assistant, ${waiting} waiting for you` : state ? `Assistant, ${state.toLowerCase()}` : "Assistant"}
          className={`ag-ask${state ? (RING[state] ?? "") : ""}`}
          open={docked}
          onClick={() => {
            if (onAssistantPage) document.querySelector<HTMLTextAreaElement>(".ag-cb textarea")?.focus();
            else toggleDock();
          }}
        >
          <span aria-hidden="true">✦</span>
          {waiting > 0 && <span className="ag-badge">{waiting}</span>}
        </IconButton>
      )}
    </>
  );
}
