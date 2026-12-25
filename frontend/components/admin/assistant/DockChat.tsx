"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { actionsFor, starterActions, type AgentAction } from "../../../lib/agent/actions";
import { useAttached } from "../../../lib/agent/attached";
import { pageBackground } from "../../../lib/agent/background";
import { refreshJobs, useJobs } from "../../../lib/agent/jobsStore";
import { contextOpen } from "../../../lib/agent/context";
import { lookingAt, openOn, useLookingDetail } from "../../../lib/agent/looking";
import type { Reply } from "../../../lib/agent/reply";
import { useHeaderPlace } from "../../header/HeaderPlace";
import { PresenceSettingsSwitches } from "../../editor/agent/PresenceSettingsSwitches";
import ContextChips from "./ContextChips";
import JobsChip from "./JobsChip";
import Transcript from "./Transcript";
import Elsewhere from "./Elsewhere";
import History from "./History";
import { useAssistantThread } from "./AssistantProvider";
import Composer, { type ComposerHandle } from "./Composer";
import Restoring from "./Restoring";
import Welcome from "./Welcome";
import Closable from "./Closable";
import WayBack from "./WayBack";
import { useGoToAnswer } from "./useGoToAnswer";
import { useHandedRequest } from "./useHandedRequest";
import { useStamped } from "./useStamped";
import CloseIcon from "../../ui/CloseIcon";
import ErrorNote from "../../ui/ErrorNote";

const FIND_A_SOURCE = "Find a source for the selected text. Use the site's own posts and the web tools you have; give the link and say how well it supports the claim. Do not invent a reference: if you find none, say so.";

/**
 * The conversation inside the panel and the phone sheet (docs/redesign board 16): what the assistant is looking at, the messages,
 * runs with their steps, proposals to answer, then quick actions for this page and the composer. The same thread as the Assistant
 * page; this is only a narrower place to read it.
 */
export default function DockChat({ phone }: { phone: boolean }) {
  const pathname = usePathname();
  const place = useHeaderPlace();
  const detail = useLookingDetail();
  const { turns, busy, restoring, stop, resume, keepWaiting, decide, openThread, thread, newChat, armSmallModel } = useAssistantThread();
  const { jobs } = useJobs();
  const [contextOff, setContextOff] = useState(false);
  const [notice, setNotice] = useStamped<string>();
  const attached = useAttached();
  /** A waiting change was answered here, so what came of it stays on screen instead of the welcome. */
  const [answered, setAnswered] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const composer = useRef<ComposerHandle>(null);

  const looking = useMemo(() => lookingAt(pathname, place?.here, detail), [pathname, place?.here, detail]);
  const actions = useMemo(() => actionsFor(pathname), [pathname]);
  const starters = useMemo(() => starterActions(pathname), [pathname]);

  // A new page is a new subject: the chip comes back.
  useEffect(() => setContextOff(false), [pathname]);

  /** What the pane adds to every message: where the owner is, what the page offers, and the selection they attached. */
  const background = useCallback(() => pageBackground(contextOff ? "" : looking.sentence), [contextOff, looking.sentence]);
  const open = useCallback(() => contextOpen() ?? (contextOff ? undefined : openOn(pathname)), [contextOff, pathname]);
  const submit = useCallback((text: string, reply?: Reply | null) => composer.current?.submit(text, undefined, reply), []);
  const nextSteps = (prompt: string, reply?: Reply | null) => ({
    retry_small: () => {
      armSmallModel();
      submit(prompt, reply);
    },
    reword: () => composer.current?.setDraft(prompt),
    new_chat: newChat,
    reopen: thread ? () => void openThread(thread.id).catch(() => undefined) : undefined,
  });

  // What opened the panel.
  useHandedRequest(composer, openThread, setNotice);

  const toEnd = useCallback(() => {
    const el = feed.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, []);
  useEffect(toEnd, [toEnd, turns, jobs.needs_you.length]);
  const letGo = useCallback(() => void (stick.current = false), []);
  useGoToAnswer(feed, "panel", letGo);

  const choose = (action: AgentAction) => {
    if (action.ask) composer.current?.setDraft(action.prompt);
    else submit(action.prompt);
  };

  // Changes waiting in conversations this panel is not showing: the tray's "needs you", answered here.
  const shown = new Set(turns.flatMap((turn) => (turn.role === "bot" ? turn.view.pending.map((item) => item.call.id) : [])));
  const elsewhere = jobs.needs_you.filter((job) => !shown.has(job.call));

  const empty = !restoring && turns.length === 0 && elsewhere.length === 0 && !answered && !attached;

  return (
    <div className="ag-dk-main" data-chat="">
      <History />
      <WayBack room="panel" />
      <div
        className="bd"
        ref={feed}
        role="log"
        aria-live="polite"
        aria-busy={busy}
        aria-label="Conversation"
        onScroll={(event) => {
          const el = event.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {attached && <div className="ag-quote">“{attached.quote.length > 240 ? `${attached.quote.slice(0, 239)}…` : attached.quote}”</div>}
        {notice && (
          <Closable name={`said ${notice.at}`}>
            <ErrorNote>
              {notice.what}
            </ErrorNote>
          </Closable>
        )}
        {restoring && turns.length === 0 && <Restoring />}
        {empty && <Welcome pathname={pathname} starters={starters} choose={choose} />}
        <Transcript
          composer={composer}
          turns={turns}
          onStop={stop}
          onResume={resume}
          onKeepWaiting={keepWaiting}
          onRetry={submit}
          onRunPlan={() => submit("Go on with the plan.")}
          onDecide={decide}
          onChanged={toEnd}
          onTryAgain={(turn, call) => {
            void decide(turn, call, false);
            submit("That is not quite right. Try again, differently.");
          }}
          nextSteps={nextSteps}
          aboutSelection={attached ? { fix: attached.suggestFix, source: () => submit(FIND_A_SOURCE) } : undefined}
        />
        <Elsewhere jobs={elsewhere} beside={turns.length > 0} onAnswered={() => setAnswered(true)} onAdded={toEnd} />
        {/* Watching it work is a thing of the editor. */}
        {pathname.startsWith("/admin/edit/") && <PresenceSettingsSwitches />}
      </div>
      <div className="ag-cp">
        {!phone && !empty && (
          <div className="chips">
            {actions.slice(0, 3).map((action) => (
              <button key={action.id} type="button" className="k-chip sm" disabled={busy} onClick={() => choose(action)}>
                {action.label}
              </button>
            ))}
          </div>
        )}
        <div className="ctx">
          Looking at
          <button type="button" className={`k-chip sm${contextOff ? " off" : ""}`} aria-pressed={!contextOff} data-tip={contextOff ? "Look at this page again" : "Stop telling it where you are"} onClick={() => setContextOff(!contextOff)}>
            <span className="lk">{contextOff ? "Nothing" : looking.label}</span> {!contextOff && <CloseIcon size={11} />}
          </button>
          <ContextChips />
          {!phone && <JobsChip />}
        </div>
        <Composer ref={composer} variant={phone ? "phone" : "dock"} background={background} open={open} onSent={() => {
          // What was just sent is at the end, also when the owner had scrolled up to the part they reply to.
          stick.current = true;
          window.setTimeout(refreshJobs, 400);
        }} />
      </div>
    </div>
  );
}
