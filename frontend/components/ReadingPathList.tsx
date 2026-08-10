import Link from "next/link";
import type { ReadingPath } from "../lib/api";
import { topicColor } from "../lib/topic";

/**
 * A reading path as an ordered list — *"read these, in this order"*.
 *
 * Numbered rather than bulleted, because the order is the answer. The last step
 * is the page you started from: the list is what to read *up to* it, so ending
 * anywhere else would leave the reader wondering where they were going.
 */
export function ReadingPathList({ path }: { path: ReadingPath | null }) {
  if (!path || path.steps.length <= 1) {
    return (
      <p className="muted">
        Nothing links to this page yet, so there is no path to it — a page reached only
        through shared tags has neighbours, not prerequisites.
      </p>
    );
  }

  const last = path.steps.length - 1;

  return (
    <ol className="path-list">
      {path.steps.map((step, index) => {
        const accent = topicColor(step.topic || undefined);
        const destination = index === last;
        return (
          <li key={step.slug} className={`path-step${destination ? " is-destination" : ""}`}>
            <span className="path-index" style={{ color: accent }} aria-hidden>
              {destination ? "→" : index + 1}
            </span>
            <Link href={step.href} className="path-body">
              <span className="path-top">
                <span className="path-title">{step.title}</span>
                <span className="path-min">{step.reading_min} min</span>
              </span>
              <span className="path-meta">
                {step.topic && (
                  <span className="path-topic" style={{ color: accent }}>
                    {step.topic}
                  </span>
                )}
                {destination ? (
                  <span className="path-why">where you were heading</span>
                ) : (
                  <span className={`path-why is-${step.ordered_by}`}>
                    {step.ordered_by === "dependency"
                      ? "ordered by the author"
                      : "ordered by rank"}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
      {path.next.length > 0 && (
        <li className="path-next">
          <span className="path-next-label">then, if you keep going</span>
          <ol className="path-next-list">
            {path.next.map((step) => (
              <li key={step.slug}>
                <Link href={step.href} className="path-next-link">
                  {step.title}
                </Link>
                <span className="path-next-min">{step.reading_min} min</span>
              </li>
            ))}
          </ol>
        </li>
      )}
    </ol>
  );
}

/**
 * How the path was built — the counterpart to Discover's internals panel.
 *
 * The point of it is the split between the two orderings. "Ordered by the
 * author" is a series part number or a wiki chapter: a fact. "Ordered by rank"
 * is a heuristic — more central, therefore probably more foundational — which a
 * summary page can easily break. Reporting the mix is what keeps the list
 * honest rather than authoritative.
 */
export function ReadingPathMethod({ path }: { path: ReadingPath | null }) {
  if (!path || path.steps.length <= 1) return null;

  const prerequisites = path.steps.slice(0, -1);
  const authored = prerequisites.filter((step) => step.ordered_by === "dependency").length;
  const heuristic = prerequisites.length - authored;

  return (
    <aside className="disc-internals">
      {/* Same body wrapper the neighbours panel uses — `.disc-internals` clips to
          its rounded corners and carries no padding of its own. */}
      <div className="disc-internals-body">
        <div className="disc-internals-h">How this was built</div>

        <p className="disc-internals-lede">
          The set comes from greedy set cover over the pages this one is linked to; the order
          from a topological sort of the links that carry a real sequence.
        </p>

        <dl className="path-facts">
          <div>
            <dt>Reading time</dt>
            <dd>{path.total_min} min</dd>
          </div>
          <div>
            <dt>Covers</dt>
            <dd>
              {path.covered} of {path.neighbourhood} linked pages
            </dd>
          </div>
          <div>
            <dt>Ordered by the author</dt>
            <dd>{authored} of {prerequisites.length}</dd>
          </div>
          <div>
            <dt>Ordered by rank</dt>
            <dd>{heuristic} of {prerequisites.length}</dd>
          </div>
        </dl>

        <p className="disc-internals-note">
          Only series parts and wiki chapters carry a sequence the author actually asserted.
          A <code>[[wikilink]]</code> says two pages are related, not which comes first, so
          the rest are placed by PageRank — more central, therefore probably more
          foundational. That is a guess, and a summary page will break it.
        </p>

        <p className="disc-internals-note">
          Shared tags are excluded entirely. They are the right signal for neighbours and the
          wrong one here: two pages tagged <code>rust</code> are about similar things, which
          is not a reason to read one before the other.
        </p>
      </div>
    </aside>
  );
}
