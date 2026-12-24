"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { waitingForOwner, type RunView } from "../../lib/agent/reducer";
import { sourcesOf } from "../../lib/agent/sources";
import { doingLabel, took } from "../../lib/agent/steps";
import type { IndexDocument } from "../../lib/api";
import { plural } from "../../lib/plural";
import type { AskConversation } from "../../lib/search/useAskConversation";
import { topicColor } from "../../lib/topic";
import RichAnswer from "../ai/RichAnswer";
import { Icon, iconOf } from "./icons";
import { kindLabel, topicOf } from "./PaletteRow";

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

/**
 * The assistant inside ⌘K (docs/redesign/Refresh54-Palette-one-window.html): the palette's box is the question and the answer stands
 * where the results were, written as it comes. Owner-only. What can be done with an answer is behind ⌘K, as it is for a row.
 */
export function AskPanel({ talk, pages, onOpenPage, goOnIn, onGoOn }: { talk: AskConversation; pages: IndexDocument[]; onOpenPage: (href: string) => void; /** Where the conversation goes on: beside this page, or in the chat this page is. */ goOnIn: "panel" | "chat"; onGoOn: (() => void) | null }) {
  const { messages, view, error } = talk;
  const feed = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const asked = messages.length;

  // The newest question stands at the top with its answer growing under it, until the owner scrolls away from the end.
  useEffect(() => {
    following.current = true;
  }, [asked]);
  useEffect(() => {
    if (following.current) feed.current?.scrollTo({ top: feed.current.scrollHeight });
  }, [messages, view, error]);

  const wants = view ? waitingForOwner(view) : [];
  return (
    <div
      className="sp-ans"
      ref={feed}
      role="log"
      aria-live="polite"
      aria-busy={view !== null}
      aria-label="Answer"
      onScroll={({ currentTarget: at }) => {
        following.current = at.scrollHeight - at.scrollTop - at.clientHeight < 40;
      }}
    >
      {messages.map((message, i) =>
        message.role === "user" ? (
          <h2 key={i} className="sp-asked">
            {message.content}
          </h2>
        ) : (
          <div key={i} className="sp-a">
            {message.took !== undefined && (
              <Status>
                {message.looked ? `Looked in ${plural(message.looked, "place")} · ` : "Answered in "}
                {took(message.took)}
              </Status>
            )}
            <RichAnswer text={message.content} streaming={false} />
            <Sources of={message.content} pages={pages} onOpen={onOpenPage} />
          </div>
        ),
      )}
      {view && (
        <div className="sp-a">
          {wants.length > 0 ? (
            <>
              <Status>It wants to change something and needs your yes first.</Status>
              {onGoOn && (
                <button type="button" className="k-btn" onClick={onGoOn}>
                  Look at it in the {goOnIn}
                </button>
              )}
            </>
          ) : (
            <Status busy>{doing(view)}</Status>
          )}
          {view.text && <RichAnswer text={view.text} streaming />}
        </div>
      )}
      {error && (
        <div className="sp-a" role="alert">
          <p className="sp-ans-err">{error}</p>
          {messages.at(-1)?.role === "user" && (
            <button type="button" className="k-btn" onClick={() => talk.again()}>
              Try again
            </button>
          )}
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
