"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, type CSSProperties } from "react";
import type { Problem } from "../../lib/agent/messages";
import { sourcesOf } from "../../lib/agent/sources";
import type { IndexDocument } from "../../lib/api";
import { withTitles } from "../../lib/search/pageTitles";
import type { AskConversation } from "../../lib/search/useAskConversation";
import { topicColor } from "../../lib/topic";
import Notice from "../admin/assistant/Notice";
import Restoring from "../admin/assistant/Restoring";
import RunLine from "../admin/assistant/RunLine";
import WaitingLines from "../admin/assistant/WaitingLines";
import RichAnswer from "../ai/RichAnswer";
import { Icon, iconOf } from "./icons";
import { kindLabel, topicOf } from "./PaletteRow";

const AskChanges = dynamic(() => import("./AskChanges"), { ssr: false });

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

/**
 * The assistant inside ⌘K (docs/redesign/Refresh54-Palette-one-window.html): the palette's box is the question and the answer stands
 * where the results were, written as it comes, with the changes it asks for and the ones it made. What it is doing, and what went
 * wrong, is drawn by the chat's own cards. Owner-only. What else can be done with an answer is behind ⌘K, as it is for a row.
 */
export function AskPanel({ talk, pages, onOpenPage, onReword }: { talk: AskConversation; pages: IndexDocument[]; onOpenPage: (href: string) => void; /** Puts a question back in the box, to be written differently. */ onReword: (question: string) => void }) {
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

  const { thread } = talk;
  const reopen = thread ? () => void talk.open(thread) : undefined;
  const steps = (question: string) => ({ retry: () => talk.again(), ask_again: () => talk.again(), retry_small: () => talk.again({ smallModel: true }), reword: () => onReword(question), new_chat: talk.reset, stop: talk.stop, reopen });
  const ofPalette = (problem: Problem) => (problem.id === "conversation_not_loaded" ? { retry: reopen } : {});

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
            <RunLine view={view} askedAt={turn.at} words={(text) => withTitles(text, pages)} goesOn={false} onRetry={() => talk.again()} onStop={talk.stop} />
            {going && !view.text && view.steps.length === 0 && asks.length === 0 && <WaitingLines />}
            {view.text && <RichAnswer text={view.text} streaming={going} />}
            {view.runId && (asks.length > 0 || view.steps.length > 0 || !going) && <AskChanges turn={turn} waiting={asks} pages={pages} onAnswer={talk.decide} onAdded={toEnd} />}
            {!going && view.text && <Sources of={view.text} pages={pages} onOpen={onOpenPage} />}
            {problem && !going && <Notice problem={problem} steps={last ? steps(turn.question) : {}} />}
          </div>,
        ];
      })}
      {talk.loading && <Restoring />}
      {error && <Notice problem={error} steps={ofPalette(error)} />}
    </div>
  );
}
