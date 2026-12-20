import Link from "next/link";
import type { BridgeStep, DiscoverPassage, Surprise } from "../../lib/api";
import { parseSnippet } from "../../lib/searchSnippet";
import { passageHref } from "./Passages";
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
export function SurpriseView({ surprise, anotherHref }: { surprise: Surprise | null; anotherHref: string }) {
  if (!surprise || (!surprise.far && !surprise.same_idea)) {
    return (
      <EmptyState title="Nothing to surprise you with yet" text="Surprises are drawn from page embeddings, and this page has none yet." />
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
