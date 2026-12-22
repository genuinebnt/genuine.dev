"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import Link from "next/link";
import Meter from "../ui/Meter";
import NumberReels from "../ui/NumberReels";
import { postPath } from "../../lib/cmsPages";
import { motionIsReduced } from "../../lib/motion";
import { DURATION_MS, EASING } from "../../lib/motionTokens";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import { formatMinutes, shortDate, type RankedTopic } from "../../lib/topicPage";

/** How long the pointer rests on a closed band before it opens, so crossing the stack doesn't riffle every band. */
const HOVER_INTENT_MS = DURATION_MS.fast;

/** The posts listed beside the newest one in an open band. */
const NEXT_POSTS = 3;

const countLabel = (count: number) => `${count} ${count === 1 ? "post" : "posts"}`;

/**
 * The numbered stack of the Topics page and Home (board 51): numbered rows of which exactly one is open, showing the topic's newest posts and a
 * year of its posting history. Every row opens to the same height, so the stack never changes size and the pointer
 * stays on the row it opened. Resting a mouse on a row opens it, a first tap opens it on a touch screen, and a second
 * press goes to the topic; the arrow keys move between rows.
 */
export default function TopicStack({ topics }: { topics: RankedTopic[] }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const openKey = topics.some((topic) => topic.key === chosen) ? chosen : topics[0]?.key;
  const list = useRef<HTMLOListElement>(null);
  const opening = useRef<number | undefined>(undefined);
  useSlideOnReorder(list, topics.map((topic) => topic.key).join(" "));

  const cancelOpening = () => window.clearTimeout(opening.current);
  const openSoon = (key: string) => {
    cancelOpening();
    opening.current = window.setTimeout(() => setChosen(key), HOVER_INTENT_MS);
  };
  const moveFocus = (event: KeyboardEvent<HTMLOListElement>) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;
    const names = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>(".ts-hit")];
    const band = (event.target as HTMLElement).closest(".ts-band");
    const next = names[names.findIndex((name) => band?.contains(name)) + step];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <ol ref={list} className="ts" onKeyDown={moveFocus} onPointerLeave={cancelOpening}>
      {topics.map((topic, index) => (
        <TopicBand
          key={topic.key}
          topic={topic}
          index={index}
          open={topic.key === openKey}
          onOpen={() => {
            cancelOpening();
            setChosen(topic.key);
          }}
          onRest={() => openSoon(topic.key)}
        />
      ))}
    </ol>
  );
}

function TopicBand({ topic, index, open, onOpen, onRest }: { topic: RankedTopic; index: number; open: boolean; onOpen: () => void; onRest: () => void }) {
  // Empty on the server and the first render, so the markup matches before hydration.
  const history = useReadHistory();
  const read = topic.slugs.filter((slug) => (history[slug]?.percent ?? 0) >= READ_PERCENT).length;
  const [newest, ...rest] = topic.recent;
  const next = rest.slice(0, NEXT_POSTS);
  // Whether this press began on a closed band: the press that opens a band must not also leave the page.
  const pressedClosed = useRef(false);

  const openOnRest = (event: PointerEvent<HTMLLIElement>) => {
    // Browsers replay a still pointer after a scroll; only a real move may open a band.
    if (open || event.pointerType !== "mouse" || (event.movementX === 0 && event.movementY === 0)) return;
    onRest();
  };

  return (
    <li
      className="ts-band"
      data-key={topic.key}
      data-open={open || undefined}
      style={{ "--c": topic.color, "--i": index } as CSSProperties}
      onPointerMove={openOnRest}
    >
      <Pulse weeks={topic.weeks} />
      <span className="ts-no">
        <NumberReels value={topic.rank} digits={2} />
      </span>
      <h2>
        <Link
          className="ts-hit"
          href={`/topics/${topic.key}`}
          aria-expanded={open}
          onPointerDown={() => (pressedClosed.current = !open)}
          onFocus={(event) => event.currentTarget.matches(":focus-visible") && onOpen()}
          onClick={(event) => {
            if (!pressedClosed.current || event.metaKey || event.ctrlKey) return;
            pressedClosed.current = false;
            event.preventDefault();
            onOpen();
          }}
        >
          <span className="ts-name">{topic.label}</span>
        </Link>
      </h2>
      <div className="ts-brief" aria-hidden={open}>
        {newest && (
          <span className="ts-latest">
            <small>{shortDate(newest.date)}</small>
            <b>{newest.title}</b>
          </span>
        )}
        <span className="ts-count">
          <b>{topic.count}</b>
          <small>{topic.count === 1 ? "post" : "posts"}</small>
        </span>
      </div>
      <div className="ts-body" inert={!open}>
        <p className="ts-facts">
          <span>{countLabel(topic.count)}</span>
          {topic.seriesCount > 0 && <span>{topic.seriesCount} series</span>}
          <span>{formatMinutes(topic.totalMinutes)}</span>
        </p>
        {topic.description && <p className="ts-why">{topic.description}</p>}
        <div className="ts-posts">
          {newest && (
            <Link className="ts-newest" href={postPath(newest.slug)}>
              <small>Newest · {newest.readingMin} min</small>
              <b>{newest.title}</b>
              {newest.summary && <span>{newest.summary}</span>}
            </Link>
          )}
          {next.length > 0 && (
            <ul className="ts-next">
              {next.map((post) => (
                <li key={post.slug}>
                  <Link href={postPath(post.slug)}>
                    <b>{post.title}</b>
                    <small>{post.readingMin} min</small>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="ts-foot">
          <Meter flat label={read === topic.count ? "All read" : `${read} of ${topic.count} read`} fraction={read / topic.count} />
          <span className="ts-go" aria-hidden>
            Open {topic.label} →
          </span>
        </div>
      </div>
    </li>
  );
}

/** The posts a week needs to fill a bar when no week had more, so a topic's single post doesn't read as a busy week. */
const FULL_BAR = 3;

/** A topic's posts per week as a row of bars. */
function Pulse({ weeks }: { weeks: number[] }) {
  const busiest = Math.max(FULL_BAR, ...weeks);
  return (
    <span className="ts-pulse" aria-hidden>
      {weeks.map((count, week) => (
        <i key={week} style={{ "--h": count / busiest } as CSSProperties} />
      ))}
    </span>
  );
}

/** When the order changes (another sort), every band slides from where it was to where it is now. */
function useSlideOnReorder(list: React.RefObject<HTMLOListElement | null>, order: string) {
  const tops = useRef(new Map<string, number>());
  const drawnOrder = useRef(order);
  useLayoutEffect(() => {
    const bands = [...(list.current?.children ?? [])] as HTMLElement[];
    const reordered = drawnOrder.current !== order;
    drawnOrder.current = order;
    bands.forEach((band) => {
      const key = band.dataset.key ?? "";
      const before = tops.current.get(key);
      tops.current.set(key, band.offsetTop);
      if (!reordered || before === undefined || before === band.offsetTop || motionIsReduced()) return;
      band.animate([{ translate: `0 ${before - band.offsetTop}px` }, { translate: "0 0" }], {
        duration: DURATION_MS.slow * 2,
        easing: EASING.standard,
      });
    });
  });
}
