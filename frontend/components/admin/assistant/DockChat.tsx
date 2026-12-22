"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { decideCall } from "../../../lib/agent/client";
import { actionsFor, starterActions, type AgentAction } from "../../../lib/agent/actions";
import { useAttached } from "../../../lib/agent/attached";
import { pageBackground } from "../../../lib/agent/background";
import { takeDockRequest, useDockRequest } from "../../../lib/agent/dock";
import { refreshJobs, useJobs } from "../../../lib/agent/jobsStore";
import { lookingAt, useLookingDetail } from "../../../lib/agent/looking";
import { useHeaderPlace } from "../../header/HeaderPlace";
import { PresenceSettingsSwitches } from "../../editor/agent/PresenceSettingsSwitches";
import ContextChips from "./ContextChips";
import JobsChip from "./JobsChip";
import Transcript from "./Transcript";
import ProposalCard from "./ProposalCard";
import History from "./History";
import { useAssistantThread } from "./AssistantProvider";
import Composer, { type ComposerHandle } from "./Composer";
import Welcome from "./Welcome";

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
  const { turns, busy, restoring, stop, keepWaiting, decide, openThread, thread, newChat, armSmallModel } = useAssistantThread();
  const { jobs } = useJobs();
  const request = useDockRequest();
  const [contextOff, setContextOff] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const attached = useAttached();
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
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
  const submit = useCallback((text: string) => composer.current?.submit(text), []);
  const nextSteps = (prompt: string) => ({
    retry_small: () => {
      armSmallModel();
      submit(prompt);
    },
    reword: () => composer.current?.setDraft(prompt),
    new_chat: newChat,
    reopen: thread ? () => void openThread(thread.id).catch(() => undefined) : undefined,
  });

  // What opened the panel: a conversation to show (the tray's Review) or a prompt to send (a palette action).
  useEffect(() => {
    if (!request) return;
    const taken = takeDockRequest();
    if (taken?.thread) {
      setNotice(null);
      // An "Open in panel" that did nothing would look broken, so a conversation that cannot be shown says why.
      openThread(taken.thread).catch((error: unknown) => setNotice(error instanceof Error && error.message.startsWith("The assistant") ? error.message : "That conversation could not be opened. Try again."));
    }
    if (taken?.prompt) submit(taken.prompt);
    if (taken?.draft) composer.current?.setDraft(taken.draft);
  }, [request, openThread, submit]);

  useEffect(() => {
    const el = feed.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [turns, jobs.needs_you.length]);

  const choose = (action: AgentAction) => {
    if (action.ask) composer.current?.setDraft(action.prompt);
    else submit(action.prompt);
  };

  // Changes waiting in conversations this panel is not showing: the tray's "needs you", answered here.
  const shown = new Set(turns.flatMap((turn) => (turn.role === "bot" ? turn.view.pending.map((item) => item.call.id) : [])));
  const elsewhere = jobs.needs_you.filter((job) => !shown.has(job.call) && !answered.has(job.call));
  const answerElsewhere = async (run: string, call: string, approve: boolean) => {
    setAnswered((all) => new Set(all).add(call));
    try {
      await decideCall(run, call, approve);
    } catch {
      setAnswered((all) => {
        const next = new Set(all);
        next.delete(call);
        return next;
      });
    }
    refreshJobs();
  };

  const empty = !restoring && turns.length === 0 && elsewhere.length === 0 && !attached;

  return (
    <div className="ag-dk-main">
      <History />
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
          <div className="err" role="alert">
            {notice}
          </div>
        )}
        {empty && <Welcome pathname={pathname} starters={starters} choose={choose} />}
        <Transcript
          answerActions
          turns={turns}
          onStop={stop}
          onKeepWaiting={keepWaiting}
          onRetry={submit}
          onRunPlan={() => submit("Go on with the plan.")}
          onDecide={decide}
          onTryAgain={(turn, call) => {
            decide(turn, call, false);
            submit("That is not quite right. Try again, differently.");
          }}
          nextSteps={nextSteps}
          aboutSelection={attached ? { fix: attached.suggestFix, source: () => submit(FIND_A_SOURCE) } : undefined}
        />
        {elsewhere.map((job) => (
          <ProposalCard key={job.call} call={{ id: job.call, tool: job.tool, args: job.args }} onAllow={() => void answerElsewhere(job.run, job.call, true)} onRefuse={() => void answerElsewhere(job.run, job.call, false)} />
        ))}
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
            <span className="lk">{contextOff ? "Nothing" : looking.label}</span> {!contextOff && <span aria-hidden="true">×</span>}
          </button>
          <ContextChips />
          {!phone && <JobsChip />}
        </div>
        <Composer ref={composer} variant={phone ? "phone" : "dock"} background={background} onSent={() => window.setTimeout(refreshJobs, 400)} />
      </div>
    </div>
  );
}
