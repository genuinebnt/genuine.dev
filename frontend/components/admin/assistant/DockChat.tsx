"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { decideCall } from "../../../lib/agent/client";
import { actionsFor, type AgentAction } from "../../../lib/agent/actions";
import { takeDockRequest, useDockRequest } from "../../../lib/agent/dock";
import { refreshJobs, setTrayOpen, useJobs, useTrayOpen } from "../../../lib/agent/jobsStore";
import { lookingAt, useLookingDetail } from "../../../lib/agent/looking";
import { useHeaderPlace } from "../../header/HeaderPlace";
import AnswerBody from "./AnswerBody";
import Changes from "./Changes";
import ProposalCard from "./ProposalCard";
import RunCard from "./RunCard";
import ThreadList from "./ThreadList";
import { useAssistantThread } from "./AssistantProvider";
import type { Turn } from "./useAssistant";

const ENDINGS: Record<string, string> = {
  stopped: "Stopped.",
  paused: "Paused: this month's AI spend reached the cap in Settings → AI.",
};

type BotTurn = Extract<Turn, { role: "bot" }>;

function Bot({ turn, number, onStop, onRetry, onDecide, onTryAgain }: { turn: BotTurn; number: number; onStop: () => void; onRetry: () => void; onDecide: (call: string, approve: boolean) => void; onTryAgain: (call: string) => void }) {
  const { view } = turn;
  return (
    <>
      <RunCard view={view} number={number} onStop={onStop} />
      {view.text && (
        <div className="msg ai">
          <AnswerBody text={view.text} streaming={view.status === "streaming"} />
        </div>
      )}
      {!view.text && view.status === "streaming" && view.steps.length === 0 && (
        <div className="msg ai">
          <span className="caret" />
        </div>
      )}
      {view.pending
        .filter((item) => item.kind === "owner")
        .map((item) => (
          <ProposalCard key={item.call.id} call={item.call} onAllow={() => onDecide(item.call.id, true)} onRefuse={() => onDecide(item.call.id, false)} onTryAgain={() => onTryAgain(item.call.id)} />
        ))}
      {view.denied.length > 0 && <p className="note">Couldn&apos;t use: {view.denied.map((item) => item.call.tool).join(", ")}</p>}
      {view.runId && view.status !== "streaming" && <Changes run={view.runId} />}
      {ENDINGS[view.status] && <p className="note">{ENDINGS[view.status]}</p>}
      {view.status === "failed" && (
        <div className="err">
          {view.error ?? "Something went wrong."}
          <span className="k-ai-acts">
            <button type="button" onClick={onRetry}>
              Retry
            </button>
          </span>
        </div>
      )}
    </>
  );
}

/**
 * The conversation inside the panel and the phone sheet (docs/redesign board 16): what the assistant is looking at, the messages,
 * runs with their steps, proposals to answer, then quick actions for this page and the composer. The same thread as the Assistant
 * page; this is only a narrower place to read it.
 */
export default function DockChat({ phone }: { phone: boolean }) {
  const pathname = usePathname();
  const place = useHeaderPlace();
  const detail = useLookingDetail();
  const { turns, busy, send, stop, decide, historyOpen, openThread } = useAssistantThread();
  const { jobs } = useJobs();
  const tray = useTrayOpen();
  const request = useDockRequest();
  const [draft, setDraft] = useState("");
  const [contextOff, setContextOff] = useState(false);
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  const feed = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const field = useRef<HTMLTextAreaElement & HTMLInputElement>(null);

  const looking = useMemo(() => lookingAt(pathname, place?.here, detail), [pathname, place?.here, detail]);
  const actions = useMemo(() => actionsFor(pathname), [pathname]);

  // A new page is a new subject: the chip comes back.
  useEffect(() => setContextOff(false), [pathname]);

  const submit = useCallback(
    (text: string) => {
      if (!text.trim() || busy) return;
      setDraft("");
      stick.current = true;
      void send(text, contextOff ? undefined : looking.sentence);
      window.setTimeout(refreshJobs, 400);
    },
    [busy, contextOff, looking.sentence, send],
  );

  // What opened the panel: a conversation to show (the tray's Review) or a prompt to send (a palette action).
  useEffect(() => {
    if (!request) return;
    const taken = takeDockRequest();
    if (taken?.thread) void openThread(taken.thread);
    if (taken?.prompt) submit(taken.prompt);
    if (taken?.draft) {
      setDraft(taken.draft);
      field.current?.focus();
    }
  }, [request, openThread, submit]);

  useEffect(() => {
    const el = feed.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [turns, jobs.needs_you.length]);

  const choose = (action: AgentAction) => {
    if (action.ask) {
      setDraft(action.prompt);
      field.current?.focus();
    } else submit(action.prompt);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
    if (event.key === "Escape" && busy) {
      event.stopPropagation();
      stop();
    } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit(draft);
    }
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

  let runNumber = 0;
  return (
    <div className="ag-dk-main">
      {historyOpen && <ThreadList />}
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
        <div className="ctx">
          Looking at
          <button type="button" className={`k-chip sm${contextOff ? " off" : ""}`} aria-pressed={!contextOff} data-tip={contextOff ? "Look at this page again" : "Stop telling it where you are"} onClick={() => setContextOff(!contextOff)}>
            {contextOff ? "Nothing" : looking.label} {!contextOff && <span aria-hidden="true">×</span>}
          </button>
          {!phone && (
            <button type="button" className="k-chip sm ag-jobs-chip" data-tray-toggle aria-expanded={tray} onClick={() => setTrayOpen(!tray)}>
              Jobs{jobs.running.length > 0 ? ` · ${jobs.running.length}` : ""}
            </button>
          )}
        </div>
        {turns.length === 0 && elsewhere.length === 0 && <p className="none">Ask about your posts, or say what to change. It proposes changes; nothing is applied until you press the button.</p>}
        {turns.map((turn) => {
          if (turn.role === "me") {
            return (
              <div className="msg me" key={turn.id}>
                {turn.text}
              </div>
            );
          }
          runNumber += 1;
          return <Bot key={turn.id} turn={turn} number={runNumber} onStop={stop} onRetry={() => submit(turn.prompt)} onDecide={(call, approve) => decide(turn.id, call, approve)} onTryAgain={(call) => {
            decide(turn.id, call, false);
            submit("That is not quite right. Try again, differently.");
          }} />;
        })}
        {elsewhere.map((job) => (
          <ProposalCard key={job.call} call={{ id: job.call, tool: job.tool, args: job.args }} onAllow={() => void answerElsewhere(job.run, job.call, true)} onRefuse={() => void answerElsewhere(job.run, job.call, false)} />
        ))}
      </div>
      <div className="ag-cp">
        {phone ? (
          <div className="ag-in">
            <input {...fieldProps("chat")} ref={field} aria-label="Message" placeholder="Ask, or say what to change" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onKeyDown} />
            <button className="go" type="button" disabled={!draft.trim() || busy} onClick={() => submit(draft)}>
              Send
            </button>
          </div>
        ) : (
          <>
            <div className="chips">
              {actions.slice(0, 3).map((action) => (
                <button key={action.id} type="button" className="k-chip sm" disabled={busy} onClick={() => choose(action)}>
                  {action.label}
                </button>
              ))}
            </div>
            <textarea {...areaProps("chat")} ref={field} aria-label="Message" placeholder="Ask, or say what to change…" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onKeyDown} />
          </>
        )}
      </div>
    </div>
  );
}
