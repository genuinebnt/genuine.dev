import Link from "next/link";
import type { CSSProperties } from "react";
import type { SearchItem } from "../lib/api";
import { parseSnippet } from "../lib/searchSnippet";
import { deriveTopic, topicColor } from "../lib/topic";

/**
 * Search results, which are a different thing from a list of posts.
 *
 * The index answers "what has been written" — a table sorted by date, where
 * aligned columns are what make it scannable. A result has to answer "why is
 * this here", so it leads with the matched passage instead of metadata. Both
 * halves are deliberate: the excerpt and the location come from the search
 * mockup this was modelled on, the topic bar and the density are ours.
 */
export function SearchResults({
  hits,
  query,
  focusedSlug,
  onFocusHit,
}: {
  hits: SearchItem[];
  query: string;
  /** The hit the link-graph panel is currently centred on, if one is shown. */
  focusedSlug?: string | null;
  onFocusHit?: (slug: string) => void;
}) {
  if (hits.length === 0) {
    return (
      <p className="sr-empty muted">
        Nothing matches “{query}”.
      </p>
    );
  }

  return (
    <div className="sr-list">
      {hits.map((hit) => {
        const topic = deriveTopic(hit.metadata as Record<string, unknown> | undefined);
        return (
          // A real anchor, so cmd-click, middle-click, "open in new tab" and
          // "copy link address" all work — none of which a click-handler row
          // gives you.
          <Link
            key={hit.slug}
            href={hit.href}
            className={`sr-hit${focusedSlug === hit.slug ? " is-focused" : ""}`}
            style={{ "--item-acc": topicColor(topic || undefined) } as CSSProperties}
            // Pointer *or* keyboard: the graph beside the list should follow
            // whichever result you're reading, however you got to it.
            onMouseEnter={() => onFocusHit?.(hit.slug)}
            onFocus={() => onFocusHit?.(hit.slug)}
          >
            <span className="sr-bar" style={{ background: topicColor(topic || undefined) }} />
            <span className="sr-body">
              <span className="sr-top">
                <span className="sr-title">{hit.title}</span>
                <span className="sr-loc">{hit.location}</span>
              </span>
              <Excerpt hit={hit} />
              <span className="sr-meta">
                {hit.date && <span>{hit.date}</span>}
                <span>{hit.reading_min} min</span>
                {topic && <span className="sr-topic">{topic}</span>}
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

/**
 * The matched passage, or the summary when the match was in the title only —
 * a headline with no highlight in it reads as a non-sequitur beside the query.
 */
function Excerpt({ hit }: { hit: SearchItem }) {
  if (!hit.snippet) {
    return hit.summary ? <span className="sr-snip sr-snip--summary">{hit.summary}</span> : null;
  }
  return (
    <span className="sr-snip">
      {parseSnippet(hit.snippet).map((segment, index) =>
        segment.match ? (
          <mark key={index}>{segment.text}</mark>
        ) : (
          // Plain text through React, never innerHTML — the snippet is document
          // content, so markup inside it must render as characters.
          <span key={index}>{segment.text}</span>
        ),
      )}
    </span>
  );
}
