"use client";

import { useState, type ReactNode } from "react";
import { openFinished, type Asked } from "../../../lib/agent/finished/open";
import { groupByPost } from "../../../lib/agent/finished/read";
import { useClosedCards } from "../../../lib/agent/closed";
import { describeCall } from "../../../lib/agent/memory";
import type { ToolCall } from "../../../lib/agent/wire";
import BasedOn from "./BasedOn";
import AnswerAll from "./AnswerAll";
import Closable from "./Closable";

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
 * their cards are one press away. A single one, and what is not about a post's words, keeps its own card. A card can be closed: its
 * change still waits, and "Accept all" leaves it out, because it is not on screen to be read.
 */
export default function WaitingCards<T extends ToolCall>({ calls, askedOf, card, onAnswer, oneByOne = false }: { calls: T[]; askedOf: (call: T) => Asked; card: (call: T) => ReactNode; onAnswer: (call: T, approve: boolean, words?: string) => Promise<boolean>; /** Every card stands open from the start, because each is something the owner asked for by name. */ oneByOne?: boolean }) {
  /** The posts whose cards the owner opened or folded, against how they start. */
  const [turned, setTurned] = useState<string[]>([]);
  const isOpen = (slug: string) => turned.includes(slug) !== oneByOne;
  const closed = useClosedCards();
  const nameOf = (call: T) => `change ${askedOf(call).run} ${call.id}`;
  const { posts } = groupByPost(calls);
  const folded = new Set(posts.filter((post) => !isOpen(post.slug)).flatMap((post) => post.calls));
  const shown = calls.filter((call) => !folded.has(call));
  return (
    <>
      {posts.map(({ slug, calls: own }) => {
        const open = isOpen(slug);
        return (
          <Closable key={slug} name={`changes ${own.map((call) => `${askedOf(call).run} ${call.id}`).join(" ")}`} folded={`${own.length} suggestions for “${slug}” wait for you`}>
            <ReadTogether slug={slug} asked={own.map(askedOf)}>
              <button type="button" aria-expanded={open} onClick={() => setTurned(turned.includes(slug) ? turned.filter((one) => one !== slug) : [...turned, slug])}>
                {open ? "Hide the cards" : "Show one by one"}
              </button>
            </ReadTogether>
          </Closable>
        );
      })}
      {shown.map((call) => (
        <Closable key={nameOf(call)} name={nameOf(call)} folded={`Waits for you: ${describeCall(call).title}`}>
          {card(call)}
        </Closable>
      ))}
      <AnswerAll calls={shown.filter((call) => closed.get(nameOf(call)) !== "closed")} onAnswer={onAnswer} />
    </>
  );
}
