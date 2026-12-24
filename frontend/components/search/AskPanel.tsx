"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { RunView } from "../../lib/agent/reducer";
import { sourcesOf } from "../../lib/agent/sources";
import { doingLabel, stepLabel, took, workDone } from "../../lib/agent/steps";
import type { IndexDocument } from "../../lib/api";
import { withTitles } from "../../lib/search/pageTitles";
import type { AskConversation, AskTurn } from "../../lib/search/useAskConversation";
import { topicColor } from "../../lib/topic";
import RichAnswer from "../ai/RichAnswer";
import { Icon, iconOf } from "./icons";
import { kindLabel, topicOf } from "./PaletteRow";

const AskChanges = dynamic(() => import("./AskChanges"), { ssr: false });

/** What the run is doing now, in its own words, until the answer itself says it. */
function doing(view: RunView): string {
  const step = view.steps.findLast(({ state }) => state === "running");
  if (step) return `${doingLabel(step.call)}…`;
  return view.text ? "Writing…" : view.steps.length > 0 ? "Thinking it over…" : "Thinking…";
}

/** The site's pages an answer used, as rows that open them. */
function Sources({ of, pages, onOpen }: { of: string; pages: IndexDocument[]; onOpen: (href: string) => void }) {
  const byHref = new Map(pages.map((page) => [page.href, page]));
  const sources = sourcesOf(of, pages).flatMap(({ href }) => byHref.get(href) ?? []);
  if (sources.length === 0) return null;
  return (
    <ul className="sp-src" aria-label="Pages this answer used">
      {sources.map((doc) => (
        <li key={doc.href}>
          <button type="button" className="sp-opt" style={{ "--c": topicColor(topicOf(doc)) } as CSSProperties} onClick={() => onOpen(doc.href)}>
            <span className="ic">
              <Icon name={iconOf({ type: "doc", doc, match: null, snippet: null })} />
            </span>
            <span className="tx">
              <span>{doc.title}</span>
            </span>
            <small>{kindLabel(doc.kind)}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** What the assistant did for an answer, in one line that opens to its steps. */
function Work({ turn: { view, took: total }, busy, pages }: { turn: AskTurn; busy: boolean; pages: IndexDocument[] }) {
  const [open, setOpen] = useState(false);
  const { steps } = view;
  const looked = workDone(steps.map(({ call }) => call));
  const line = busy ? doing(view) : total === undefined ? looked : looked ? `${looked} · ${took(total)}` : `Answered in ${took(total)}`;
  if (!line) return null;
  if (steps.length === 0) return <Status busy={busy}>{line}</Status>;
  return (
    <div className="sp-work">
      <button type="button" className={`sp-status${busy ? " busy" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="spark" />
        {line}
        <Icon name="down" />
      </button>
      {open && (
        <ol className="sp-steps" aria-label="What the assistant did">
          {steps.map(({ call, state, ms }) => (
            <li key={call.id} className={state}>
              <span>{withTitles(stepLabel(call), pages)}</span>
              {state === "failed" ? <small>failed</small> : ms !== undefined && <small>{took(ms)}</small>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * The assistant inside ⌘K (docs/redesign/Refresh54-Palette-one-window.html): the palette's box is the question and the answer stands
 * where the results were, written as it comes, with the changes it asks for and the ones it made. Owner-only. What else can be done
 * with an answer is behind ⌘K, as it is for a row.
 */
export function AskPanel({ talk, pages, onOpenPage }: { talk: AskConversation; pages: IndexDocument[]; onOpenPage: (href: string) => void }) {
  const { turns, waiting, sending, error } = talk;
  const feed = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const asked = turns.length;

  // The newest question stands at the top with its answer growing under it, until the owner scrolls away from the end.
  useEffect(() => {
    following.current = true;
  }, [asked]);
  const toEnd = () => {
    if (following.current) feed.current?.scrollTo({ top: feed.current.scrollHeight });
  };
  useEffect(toEnd, [turns, waiting.length, error]);

  return (
    <div
      className="sp-ans"
      ref={feed}
      role="log"
      aria-live="polite"
      aria-busy={sending}
      aria-label="Answer"
      onScroll={({ currentTarget: at }) => {
        following.current = at.scrollHeight - at.scrollTop - at.clientHeight < 40;
      }}
    >
      {turns.map((turn, at) => {
        const last = at === asked - 1;
        const going = last && sending;
        const asks = last ? waiting : [];
        const { view, problem } = turn;
        return [
          <h2 key={`q${at}`} className="sp-asked">
            {turn.question}
          </h2>,
          <div key={`a${at}`} className="sp-a">
            <Work turn={turn} busy={going && asks.length === 0} pages={pages} />
            {view.text && <RichAnswer text={view.text} streaming={going} />}
            {view.runId && (asks.length > 0 || view.steps.length > 0 || !going) && <AskChanges turn={turn} waiting={asks} pages={pages} onAnswer={talk.decide} onAdded={toEnd} />}
            {!going && view.text && <Sources of={view.text} pages={pages} onOpen={onOpenPage} />}
            {problem && !going && (
              <div role="alert">
                <p className="sp-ans-err">{problem}</p>
                {last && (
                  <button type="button" className="k-btn" onClick={() => talk.again()}>
                    Try again
                  </button>
                )}
              </div>
            )}
          </div>,
        ];
      })}
      {error && (
        <div className="sp-a" role="alert">
          <p className="sp-ans-err">{error}</p>
        </div>
      )}
    </div>
  );
}

function Status({ busy = false, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <p className={`sp-status${busy ? " busy" : ""}`}>
      <Icon name="spark" />
      {children}
    </p>
  );
}
