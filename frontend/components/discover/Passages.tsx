import Link from "next/link";
import type { DiscoverPassage, DiscoverResult } from "../../lib/api";
import { parseSnippet } from "../../lib/searchSnippet";
import { topicColor } from "../../lib/topic";
import FillBar from "../ui/FillBar";
import { UnlessRead } from "./ReadFilter";
import EmptyState from "../ui/EmptyState";
import TopicPill from "../ui/TopicPill";

/** Words a text fragment link quotes to find the passage on its page. */
const FRAGMENT_WORDS = 8;

/**
 * A link that scrolls the page to the passage, through a URL text fragment
 * (`#:~:text=`). Browsers without fragment support simply open the page; one
 * whose rendered text differs from the passage (a code block, a directive)
 * opens it at the top.
 */
export function passageHref(href: string, passage: DiscoverPassage | null): string {
  if (!passage) return href;
  const words = parseSnippet(passage.text)
    .map((segment) => segment.text)
    .join("")
    .replace(/^\s*…\s*/, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, FRAGMENT_WORDS)
    .join(" ");
  return words ? `${href}#:~:text=${encodeURIComponent(words)}` : href;
}

export function PassageText({ passage }: { passage: DiscoverPassage }) {
  return (
    <>
      {parseSnippet(passage.text).map((segment, index) =>
        segment.match ? <mark key={index}>{segment.text}</mark> : <span key={index}>{segment.text}</span>,
      )}
    </>
  );
}

/** Similarity for the big number: `1 − distance` as a percentage, or the fallback's own bar. */
function similarity(result: DiscoverResult) {
  return result.distance === null ? result.score : Math.round((1 - result.distance) * 100);
}

function measure(result: DiscoverResult, fromPage: boolean) {
  if (result.distance !== null) return `distance ${result.distance.toFixed(2)}`;
  if (!fromPage) return "full text";
  return `${result.shared_tags.length} shared tag${result.shared_tags.length === 1 ? "" : "s"}`;
}

/** The Passages view: each result with the passage that put it there. */
export function Passages({
  results,
  fromPage,
  semantic,
}: {
  results: DiscoverResult[];
  /** Searched from a page (not a question), so "no shared tags" means something. */
  fromPage: boolean;
  semantic: boolean;
}) {
  if (results.length === 0) {
    return (
      <EmptyState title="Nothing close enough" text="No published page is near this yet. Try another page, or ask in other words." />
    );
  }
  return (
    <div className="k-stag dsc-hits">
      {results.map((result, index) => {
        const sim = similarity(result);
        return (
          <UnlessRead key={result.slug} slug={result.slug}>
            <Link
              className="dsc-hit k-lift"
              href={passageHref(result.href, result.passage)}
              style={{ "--c": topicColor(result.topic || undefined), "--i": index } as React.CSSProperties}
            >
              <div className="dsc-hit-main">
                <div className="dsc-hit-tags">
                  <span className="dsc-num">#{index + 1}</span>
                  {result.topic && <TopicPill label={result.topic} color={topicColor(result.topic)} />}
                  <span className="k-pill">{result.kind}</span>
                  {fromPage && semantic && result.shared_tags.length === 0 && (
                    <span className="k-pill c" style={{ "--c": "var(--fnc)" } as React.CSSProperties}>
                      no shared tags
                    </span>
                  )}
                </div>
                <h4>{result.title}</h4>
                <div className="dsc-psg">
                  <span className="dsc-psg-text">
                    {result.passage ? <PassageText passage={result.passage} /> : result.summary}
                  </span>
                  <small>
                    {result.passage?.index ? `¶ ${result.passage.index} · jump to passage →` : "open →"}
                  </small>
                </div>
              </div>
              <div className="dsc-sim">
                <b>{sim}%</b>
                <FillBar kind="knob" fraction={sim / 100} color="var(--fnc)" />
                <span className="k-cap">{measure(result, fromPage)}</span>
              </div>
            </Link>
          </UnlessRead>
        );
      })}
    </div>
  );
}
