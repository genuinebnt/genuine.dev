import Link from "next/link";
import type { BridgeStep, DiscoverPassage, GraphNode, Surprise } from "../../lib/api";
import type { SurpriseCandidate } from "../../lib/discoverFallback";
import { plural } from "../../lib/plural";
import { parseSnippet } from "../../lib/searchSnippet";
import { passageHref } from "./Passages";
import { CloseByCard } from "./CloseByCard";
import EmptyState from "../ui/EmptyState";

const HOP_WORDS: Record<BridgeStep["hop"], string> = {
  authored: "links to",
  tag: "shares tags with",
  semantic: "reads like",
};

/** Passages are chunks of a page; the bridge quotes the opening words of each. */
const QUOTE_WORDS = 14;

function quote(passage: DiscoverPassage) {
  const words = parseSnippet(passage.text)
    .map((segment) => segment.text)
    .join("")
    .split(/\s+/)
    .filter(Boolean);
  return words.length > QUOTE_WORDS ? `${words.slice(0, QUOTE_WORDS).join(" ")}…` : words.join(" ");
}

/**
 * "Surprise me": two pages a neighbour list wouldn't put first. One far but
 * related, with the route that joins it to the source; one in another topic
 * with no tags in common, with the two passages that say the same thing.
 */
export function SurpriseView({
  surprise,
  fallback,
  anotherHref,
}: {
  surprise: Surprise | null;
  /** What to show when the page isn't embedded: built from topics and shared tags. Null when the page list failed. */
  fallback: SurpriseFallback | null;
  anotherHref: string;
}) {
  if (!surprise || (!surprise.far && !surprise.same_idea)) {
    return fallback ? (
      <TagSurprise fallback={fallback} anotherHref={anotherHref} />
    ) : (
      <EmptyState title="Pick a page" text="A surprise starts from a page. Choose one on the left, or ask a question." />
    );
  }
  const { source, far, same_idea: sameIdea } = surprise;
  return (
    <div className="dsc-surs">
      {far && (
        <section className="dsc-sur">
          <div className="k-eyebrow" style={{ "--c": "var(--vio)" } as React.CSSProperties}>
            <span className="dot" />
            Far, but related{far.result.distance !== null && ` · ${far.result.distance.toFixed(2)}`}
          </div>
          <h3>{far.result.title}</h3>
          <div className="dsc-bridge">
            <span>{source.title}</span>
            {far.bridge.length === 0 ? (
              <>
                →<em>reads like</em>→<span>{far.result.title}</span>
              </>
            ) : (
              far.bridge.map((step) => (
                <span key={step.slug} className="dsc-bridge-step">
                  →<em>{HOP_WORDS[step.hop]}</em>→<span>{step.title}</span>
                </span>
              ))
            )}
          </div>
          <div className="dsc-sur-acts">
            <Link className="k-btn go" href={far.result.href}>
              Read it
            </Link>
            <Link className="k-btn" href={anotherHref} scroll={false}>
              Another
            </Link>
          </div>
        </section>
      )}
      {sameIdea && (
        <section className="dsc-sur plain">
          <div className="k-eyebrow" style={{ "--c": "var(--bad)" } as React.CSSProperties}>
            <span className="dot" />
            Different topic, same idea
            {sameIdea.result.distance !== null && ` · ${sameIdea.result.distance.toFixed(2)}`}
          </div>
          <h3>
            <Link href={passageHref(sameIdea.result.href, sameIdea.passage)}>{sameIdea.result.title}</Link>
          </h3>
          <div className="dsc-bridge">
            <span>{quote(sameIdea.source_passage)}</span>≈<span>{quote(sameIdea.passage)}</span>
          </div>
        </section>
      )}
    </div>
  );
}

export type SurpriseFallback = {
  source: GraphNode;
  /** Other-topic pages, the best route first. */
  candidates: SurpriseCandidate[];
  /** Same-topic pages, nearest first. */
  close: GraphNode[];
  /** Which candidate this turn shows; "Another" adds one. */
  turn: number;
};

/** Without embeddings: an other-topic page with a tag in common, and the nearest same-topic page not yet read. */
function TagSurprise({ fallback, anotherHref }: { fallback: SurpriseFallback; anotherHref: string }) {
  const { source, candidates, close, turn } = fallback;
  const pick = candidates.length > 0 ? candidates[turn % candidates.length] : null;
  if (!pick && close.length === 0) {
    return (
      <EmptyState
        title="Only one page to go on"
        text="A surprise needs a second page: one in another topic, or one that shares a tag. Publish another and it will have something to offer."
      />
    );
  }
  return (
    <div className="dsc-surs">
      {pick && (
        <section className="dsc-sur">
          <div className="k-eyebrow" style={{ "--c": "var(--vio)" } as React.CSSProperties}>
            <span className="dot" />
            {pick.shared.length > 0
              ? `Another topic, ${plural(pick.shared.length, "tag")} in common`
              : "Another topic"}
          </div>
          <h3>{pick.node.title}</h3>
          <div className="dsc-bridge">
            <span>{source.title}</span>
            {pick.shared.length > 0 ? (
              <>
                →<em>shares {pick.shared.length === 1 ? "tag" : "tags"}</em>→<span>{pick.shared.join(" · ")}</span>→<em>with</em>→
              </>
            ) : (
              <>
                →<em>over in {pick.node.topic}</em>→
              </>
            )}
            <span>{pick.node.title}</span>
          </div>
          <div className="dsc-sur-acts">
            <Link className="k-btn go" href={pick.node.href}>
              Read it
            </Link>
            {candidates.length > 1 && (
              <Link className="k-btn" href={anotherHref} scroll={false}>
                Another
              </Link>
            )}
          </div>
        </section>
      )}
      <CloseByCard candidates={close} topic={source.topic} />
    </div>
  );
}
