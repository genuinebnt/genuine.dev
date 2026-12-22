"use client";

import { useState } from "react";
import Link from "next/link";
import { postPath } from "../../lib/cmsPages";
import type { TopicSeries, TopicSeriesPart } from "../../lib/topicPage";
import type { SeenState } from "../ui/SeenGlyph";
import { useRestToOpen } from "./useRestToOpen";

/** The most parts that leave room for a title inside the open cell; a longer series wraps its cells and puts the title below. */
const MAX_IN_LINE = 8;

type Props = {
  series: TopicSeries[];
  stateOf: (slug: string) => SeenState;
  /** Whether a picked tag leaves this post out. */
  isFaded: (tags: string[]) => boolean;
  /** Reports the part under the pointer, so the page can light its tags. */
  onPoint: (tags: string[] | null) => void;
};

/**
 * The topic's series as tracks (board 52): a cell per part, filled once read, one cell open with its title. The open cell
 * starts on the next part to read and goes back there when the pointer leaves the track.
 */
export default function SeriesTracks({ series, stateOf, isFaded, onPoint }: Props) {
  return (
    <ul className="topic-tracks">
      {series.map((entry) => (
        <Track key={entry.slug} series={entry} stateOf={stateOf} isFaded={isFaded} onPoint={onPoint} />
      ))}
    </ul>
  );
}

function Track({ series, stateOf, isFaded, onPoint }: Omit<Props, "series"> & { series: TopicSeries }) {
  const { parts } = series;
  const [pointed, setPointed] = useState<string | null>(null);
  const readCount = parts.filter((part) => stateOf(part.slug) === "read").length;
  const next = parts.find((part) => stateOf(part.slug) !== "read");
  const open = parts.find((part) => part.slug === pointed) ?? next ?? parts[parts.length - 1];
  if (!open) return null;
  const captionOf = (part: TopicSeriesPart) => {
    const state = stateOf(part.slug);
    if (state === "read") return `${part.readingMin} min · read`;
    if (part.slug !== next?.slug) return `${part.readingMin} min`;
    return `${part.readingMin} min · ${readCount > 0 || state === "started" ? "next" : "start here"}`;
  };

  return (
    <li className="tt-row" data-long={parts.length > MAX_IN_LINE || undefined}>
      <Link className="tt-name" href={`/series/${series.slug}`}>
        <b>{series.name}</b>
        <small>{readCount === parts.length ? "All read" : `${readCount} of ${parts.length} read`}</small>
      </Link>
      <ol
        className="tt-cells"
        onPointerLeave={(event) => {
          if (event.pointerType !== "mouse") return;
          setPointed(null);
          onPoint(null);
        }}
      >
        {parts.map((part) => (
          <Cell
            key={part.slug}
            part={part}
            state={stateOf(part.slug)}
            caption={captionOf(part)}
            open={part.slug === open.slug}
            faded={isFaded(part.tags)}
            onOpen={() => setPointed(part.slug)}
            onEnter={() => onPoint(part.tags)}
          />
        ))}
      </ol>
      <Link className="tt-line" href={postPath(open.slug)}>
        <b>{open.name}</b>
        <small>{captionOf(open)}</small>
      </Link>
    </li>
  );
}

function Cell({ part, state, caption, open, faded, onOpen, onEnter }: { part: TopicSeriesPart; state: SeenState; caption: string; open: boolean; faded: boolean; onOpen: () => void; onEnter: () => void }) {
  const rest = useRestToOpen(open, onOpen);
  return (
    <li className="tt-cell" data-open={open || undefined} data-state={state} data-faded={faded || undefined} onPointerEnter={(event) => event.pointerType === "mouse" && onEnter()} {...rest.item}>
      <Link href={postPath(part.slug)} aria-label={`Part ${part.number}: ${part.name}, ${caption}`} {...rest.link}>
        <span className="tt-no">{part.number}</span>
        <span className="tt-body">
          <b>{part.name}</b>
          <small>{caption}</small>
        </span>
      </Link>
    </li>
  );
}
