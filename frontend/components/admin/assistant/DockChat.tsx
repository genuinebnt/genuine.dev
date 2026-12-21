"use client";

import { areaProps, fieldProps } from "@/lib/fieldKinds";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { decideCall } from "../../../lib/agent/client";
import { actionsFor, type AgentAction } from "../../../lib/agent/actions";
import { attachedSentence, detachSelection, useAttached } from "../../../lib/agent/attached";
import { takeDockRequest, useDockRequest } from "../../../lib/agent/dock";
import { refreshJobs, setTrayOpen, useJobs, useTrayOpen } from "../../../lib/agent/jobsStore";
import { lookingAt, useLookingDetail } from "../../../lib/agent/looking";
import { useHeaderPlace } from "../../header/HeaderPlace";
import Transcript from "./Transcript";
import ProposalCard from "./ProposalCard";
import ThreadList from "./ThreadList";
import { useAssistantThread } from "./AssistantProvider";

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
  const { turns, busy, send, stop, decide, historyOpen, openThread } = useAssistantThread();
  const { jobs } = useJobs();
  const tray = useTrayOpen();
  const request = useDockRequest();
  const [draft, setDraft] = useState("");
  const [contextOff, setContextOff] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const attached = useAttached();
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
      const context = [contextOff ? "" : looking.sentence, attached ? attachedSentence(attached) : ""].filter(Boolean).join(" ");
      void send(text, context || undefined);
      window.setTimeout(refreshJobs, 400);
    },
    [attached, busy, contextOff, looking.sentence, send],
  );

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
            <span className="lk">{contextOff ? "Nothing" : looking.label}</span> {!contextOff && <span aria-hidden="true">×</span>}
          </button>
          {attached && (
            <button type="button" className="k-chip sm" data-tip="Stop telling it about the selection" onClick={detachSelection}>
              {attached.label} <span aria-hidden="true">×</span>
            </button>
          )}
          {!phone && (
            <button type="button" className="k-chip sm ag-jobs-chip" data-tray-toggle aria-expanded={tray} onClick={() => setTrayOpen(!tray)}>
              Jobs{jobs.running.length > 0 ? ` · ${jobs.running.length}` : ""}
            </button>
          )}
        </div>
        {attached && <div className="ag-quote">“{attached.quote.length > 240 ? `${attached.quote.slice(0, 239)}…` : attached.quote}”</div>}
        {notice && (
          <div className="err" role="alert">
            {notice}
          </div>
        )}
        {turns.length === 0 && elsewhere.length === 0 && <p className="none">Ask about your posts, or say what to change. It proposes changes; nothing is applied until you press the button.</p>}
        <Transcript
          turns={turns}
          onStop={stop}
          onRetry={submit}
          onDecide={decide}
          onTryAgain={(turn, call) => {
            decide(turn, call, false);
            submit("That is not quite right. Try again, differently.");
          }}
          aboutSelection={attached ? { fix: attached.suggestFix, source: () => submit(FIND_A_SOURCE) } : undefined}
        />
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
