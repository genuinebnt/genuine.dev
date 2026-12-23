"use client";

import { Fragment, useState, type ReactNode } from "react";
import { openFinished, type Asked } from "../../../lib/agent/finished/open";
import { groupByPost } from "../../../lib/agent/finished/read";
import type { ToolCall } from "../../../lib/agent/wire";
import BasedOn from "./BasedOn";
import AnswerAll from "./AnswerAll";

/** Opens a post with its changes in it, in place of one card for each (docs/redesign/ReadFinished.html). */
export function ReadTogether({ slug, asked, children }: { slug: string; asked: Asked[]; /** What stands beside the button. */ children?: ReactNode }) {
  const title = `${asked.length} suggestions for “${slug}”`;
  return (
    <div className="ag-pd" role="group" aria-label={title}>
      <div className="h">{title}</div>
      <p className="q">Read the post with all of them in it, then say yes once.</p>
      <BasedOn askers={asked} />
      <div className="k-ai-acts">
        <button className="go" type="button" onClick={() => openFinished(slug, asked)}>
          Read it finished
        </button>
        {children}
      </div>
    </div>
  );
}

/**
 * The changes that wait for the owner, wherever the assistant shows them. Two or more for one post are read together in it;
 * their cards are one press away. A single one, and what is not about a post's words, keeps its own card.
 */
export default function WaitingCards<T extends ToolCall>({ calls, askedOf, card, onAnswer }: { calls: T[]; askedOf: (call: T) => Asked; card: (call: T) => ReactNode; onAnswer: (call: T, approve: boolean, words?: string) => Promise<boolean> }) {
  /** The posts whose cards the owner asked to see one by one. */
  const [apart, setApart] = useState<string[]>([]);
  const { posts } = groupByPost(calls);
  const folded = new Set(posts.filter((post) => !apart.includes(post.slug)).flatMap((post) => post.calls));
  const shown = calls.filter((call) => !folded.has(call));
  return (
    <>
      {posts.map(({ slug, calls: own }) => {
        const open = apart.includes(slug);
        return (
          <ReadTogether key={slug} slug={slug} asked={own.map(askedOf)}>
            <button type="button" aria-expanded={open} onClick={() => setApart(open ? apart.filter((one) => one !== slug) : [...apart, slug])}>
              {open ? "Hide the cards" : "Show one by one"}
            </button>
          </ReadTogether>
        );
      })}
      {shown.map((call) => (
        <Fragment key={`${askedOf(call).run} ${call.id}`}>{card(call)}</Fragment>
      ))}
      <AnswerAll calls={shown} onAnswer={onAnswer} />
    </>
  );
}
