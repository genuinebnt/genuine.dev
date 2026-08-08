import type { DiscoverInternals, ExactNeighbour } from "../lib/api";

const millis = (micros: number) => `${(micros / 1000).toFixed(1)} ms`;

/** Rows shown in the exact ranking — a few past `k`, so the cut is visible. */
const RANKING_ROWS = 3;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 0
    ? (values[middle - 1] + values[middle]) / 2
    : values[middle];
}

/**
 * What the search measured, as measurements.
 *
 * An approximate index trades recall for speed, so both numbers are reported —
 * but everything here is a figure the search actually produced on this
 * request, not a description of how the algorithm works.
 */
export function DiscoverInternalsPanel({ internals }: { internals: DiscoverInternals }) {
  if (internals.signal === "tags") {
    return (
      <section className="disc-internals" aria-label="How these were found">
        <div className="disc-internals-body">
        <h2 className="disc-internals-h">How these were found</h2>
        <p className="disc-internals-sub">Tag overlap — no vectors involved.</p>
        <dl className="disc-facts">
          <div>
            <dt>Documents scanned</dt>
            <dd>{internals.documents_scanned}</dd>
          </div>
          <div>
            <dt>Ranked by</dt>
            <dd>shared tags, then topic</dd>
          </div>
          <div>
            <dt>Recall</dt>
            <dd>exact — every candidate compared</dd>
          </div>
        </dl>
        <p className="disc-note">{internals.reason}</p>
        </div>
      </section>
    );
  }

  const {
    model,
    documents_indexed,
    chunks_indexed,
    ef_search,
    approximate_micros,
    exact_micros,
    k,
    recall_at_k,
    missed,
    distribution,
  } = internals;

  const missedSlugs = new Set(missed.map((neighbour) => neighbour.slug));
  const exactTop = distribution.slice(0, k);
  const speedup = exact_micros > 0 ? exact_micros / Math.max(approximate_micros, 1) : 1;
  const nearest = distribution[0]?.distance ?? 0;
  const furthest = distribution.at(-1)?.distance ?? 1;
  const span = Math.max(furthest - nearest, 0.0001);
  const middle = median(distribution.map((neighbour) => neighbour.distance));
  // Anything nearer than the midpoint between the closest hit and the corpus
  // median is meaningfully related rather than merely closest-available.
  const strongBand = (nearest + middle) / 2;
  const strong = distribution.filter((neighbour) => neighbour.distance <= strongBand).length;
  const ranked: ExactNeighbour[] = distribution.slice(0, k + RANKING_ROWS);

  return (
    <section className="disc-internals" aria-label="How these were found">
      <div className="disc-internals-body">
      <h2 className="disc-internals-h">How these were found</h2>
      <p className="disc-internals-sub">
        Cosine search over <b>{chunks_indexed}</b> passages from <b>{documents_indexed}</b>{" "}
        pages · <code>{model}</code>
      </p>

      <div className="disc-pills">
        <span className="disc-pill">
          ef_search <b>{ef_search}</b>
        </span>
        <span className={`disc-pill${recall_at_k === 1 ? " is-good" : " is-warn"}`}>
          recall@{k} <b>{Math.round(recall_at_k * 100)}%</b>
        </span>
        {/* At this corpus size the indexed query genuinely loses sometimes —
            walking the graph costs more than scanning 200-odd rows. Saying
            "0.8× faster" would be a wrong word wrapped around a right
            number. */}
        <span className="disc-pill">
          {speedup >= 1 ? (
            <>
              <b>{speedup.toFixed(1)}×</b> faster
            </>
          ) : (
            <>
              <b>{(1 / speedup).toFixed(1)}×</b> slower
            </>
          )}
        </span>
      </div>

      <div className="disc-bars">
        <div className="disc-bar-row">
          <span className="disc-bar-label">indexed</span>
          <span className="disc-bar-track">
            <span
              className="disc-bar-fill is-fast"
              style={{ width: `${(approximate_micros / Math.max(exact_micros, 1)) * 100}%` }}
            />
          </span>
          <span className="disc-bar-value">{millis(approximate_micros)}</span>
        </div>
        <div className="disc-bar-row">
          <span className="disc-bar-label">exhaustive</span>
          <span className="disc-bar-track">
            <span className="disc-bar-fill is-slow" style={{ width: "100%" }} />
          </span>
          <span className="disc-bar-value">{millis(exact_micros)}</span>
        </div>
      </div>

      <dl className="disc-facts">
        <div>
          <dt>Closest</dt>
          <dd>{nearest.toFixed(3)}</dd>
        </div>
        <div>
          <dt>Corpus median</dt>
          <dd>{middle.toFixed(3)}</dd>
        </div>
        <div>
          <dt>Furthest</dt>
          <dd>{furthest.toFixed(3)}</dd>
        </div>
        <div>
          <dt>Strongly related</dt>
          <dd>
            {strong} of {distribution.length} pages
          </dd>
        </div>
      </dl>

      <h3 className="disc-internals-h3">Exact ranking</h3>
      <ol className="disc-ranking">
        {ranked.map((neighbour, index) => {
          const beyondK = index >= k;
          const wasMissed = missedSlugs.has(neighbour.slug);
          return (
            <li
              key={neighbour.slug}
              className={`disc-rank-row${beyondK ? " is-beyond" : ""}${wasMissed ? " is-missed" : ""}`}
            >
              <span className="disc-rank-n">{index + 1}</span>
              <span className="disc-rank-title">{neighbour.title}</span>
              {wasMissed && <span className="disc-rank-flag">missed</span>}
              <span className="disc-mono">{neighbour.distance.toFixed(3)}</span>
            </li>
          );
        })}
      </ol>
      <p className="disc-note">
        Rows {k + 1}–{ranked.length} are past the cut. The exhaustive scan produced this
        ranking with index scans off, so it is the exact answer the {Math.round(recall_at_k * 100)}%
        above is measured against.
      </p>

      <h3 className="disc-internals-h3">Every page, by distance</h3>
      <div
        className="disc-strip"
        role="img"
        aria-label={`Distance distribution across ${distribution.length} pages`}
      >
        {distribution.map((neighbour) => {
          const position = ((neighbour.distance - nearest) / span) * 100;
          const returned = exactTop.includes(neighbour) && !missedSlugs.has(neighbour.slug);
          const state = returned ? "is-returned" : missedSlugs.has(neighbour.slug) ? "is-missed" : "";
          return (
            <span
              key={neighbour.slug}
              className={`disc-tick ${state}`}
              style={{ left: `${position}%` }}
              title={`${neighbour.title} — ${neighbour.distance.toFixed(4)}`}
            />
          );
        })}
      </div>
      <div className="disc-strip-axis">
        <span>{nearest.toFixed(3)}</span>
        <span>median {middle.toFixed(3)}</span>
        <span>{furthest.toFixed(3)}</span>
      </div>
      <div className="disc-strip-key">
        <span>
          <i className="disc-key-dot is-returned" /> returned
        </span>
        <span>
          <i className="disc-key-dot is-missed" /> missed
        </span>
        <span>
          <i className="disc-key-dot" /> not returned
        </span>
      </div>
      </div>
    </section>
  );
}
