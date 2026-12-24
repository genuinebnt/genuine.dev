"use client";

import { useState } from "react";
import { Deck } from "./Deck";
import { PartHead } from "./PageHead";
import { PickCard, type PhonePost, type PickAction } from "./PostParts";

/** A few chosen posts, numbered, one to a swipe: Home's Featured and a topic's Start here. */
export function PickDeck({ title, items, topicSaid, startAt, actionOf }: { title: string; items: PhonePost[]; topicSaid?: boolean; startAt?: number; actionOf: (item: PhonePost) => PickAction }) {
  const [front, setFront] = useState(0);
  return (
    <>
      <PartHead aside={items.length > 1 && <span>{`${front + 1} of ${items.length}`}</span>}>{title}</PartHead>
      <Deck label={title} startAt={startAt} onShow={setFront}>
        {items.map((item, index) => (
          <PickCard key={item.post.slug} item={item} number={index + 1} topicSaid={topicSaid} action={actionOf(item)} />
        ))}
      </Deck>
    </>
  );
}
