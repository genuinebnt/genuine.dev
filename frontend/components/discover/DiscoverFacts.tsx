import Link from "next/link";
import type { Discovery } from "../../lib/api";
import { type DiscoverState, type DistanceBin, discoverHref, distanceBins, scoreBins } from "../../lib/discover";

/** The right panel's bar histogram: every page, best match on the left, the returned ones accented. */
function HistogramCard({ title, label, bins }: { title: string; label: string; bins: DistanceBin[] }) {
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>{title}</span>
      </h5>
      <div className="dsc-hist" role="img" aria-label={label}>
        {bins.map((bin, index) => (
          <i key={index} className={bin.returned ? "k" : ""} style={{ height: `${8 + bin.height * 84}px` }} />
        ))}
      </div>
      <div className="dsc-ax">
        <span>near</span>
        <span>far</span>
      </div>
    </section>
  );
}

const millis = (micros: number) => `${(micros / 1000).toFixed(1)} ms`;

/**
 * The right panel: what the search measured, as measurements. An approximate
 * index trades recall for speed, so both the indexed and the exhaustive times
 * are shown, and agreement says how much of the exact answer the index found.
 */
export function DiscoverFacts({ discovery, state }: { discovery: Discovery; state: DiscoverState }) {
  const { internals, results, source, others_asked } = discovery;
  const linked = results.filter((result) => result.linked).length;
  return (
    <aside className="ly-rp" aria-label="How these were found">
      {internals.signal === "embeddings" ? (
        <>
          <section className="ly-pn">
            <h5 className="ly-pnh">
              <span>How these were found</span>
            </h5>
            <div className="k-rdbar" style={{ "--c": "var(--fnc)" } as React.CSSProperties}>
              <div className="t">
                <span>HNSW index</span>
                <b>{millis(internals.approximate_micros)}</b>
              </div>
              <i>
                <u
                  style={{
                    width: `${Math.max(2, (internals.approximate_micros / Math.max(internals.exact_micros, 1)) * 100)}%`,
                  }}
                />
              </i>
            </div>
            <div className="k-rdbar" style={{ "--c": "var(--dim)" } as React.CSSProperties}>
              <div className="t">
                <span>Exhaustive</span>
                <b>{millis(internals.exact_micros)}</b>
              </div>
              <i>
                <u style={{ width: "100%" }} />
              </i>
            </div>
            <div className="ly-kv dsc-kv">
              <div>
                <span>Model</span>
                <b>{internals.model} · 1024 d</b>
              </div>
              <div>
                <span>Distance</span>
                <b>cosine</b>
              </div>
              <div>
                <span>Agreement</span>
                <b style={{ color: internals.missed.length === 0 ? "var(--grn)" : "var(--warn)" }}>
                  {internals.k - internals.missed.length} of {internals.k}
                </b>
              </div>
            </div>
          </section>
          <HistogramCard
            title="Distance, all pages"
            label={`Distance from the search to ${internals.distribution.length} pages`}
            bins={distanceBins(
              internals.distribution.map((page) => page.distance),
              results.flatMap((result) => (result.distance === null ? [] : [result.distance])),
            )}
          />
        </>
      ) : (
        <>
        <section className="ly-pn">
          <h5 className="ly-pnh">
            <span>How these were found</span>
          </h5>
          <p>{internals.reason}</p>
          <div className="ly-kv dsc-kv">
            <div>
              <span>Signal</span>
              <b>{internals.signal === "tags" ? "shared tags" : "full text"}</b>
            </div>
            <div>
              <span>Pages scanned</span>
              <b>{internals.documents_scanned}</b>
            </div>
          </div>
        </section>
        <HistogramCard
          title={internals.signal === "tags" ? "Shared tags, all pages" : "Word match, all pages"}
          label={`How well each of ${internals.scores.length} pages matches`}
          bins={scoreBins(internals.scores, results.length)}
        />
        </>
      )}
      {others_asked.length > 0 && (
        <section className="ly-pn">
          <h5 className="ly-pnh">
            <span>Others asked</span>
          </h5>
          <ul className="gr-nb">
            {others_asked.map((asked) => (
              <li key={asked.question}>
                <Link href={discoverHref(state, { question: asked.question, mode: "passages" })}>
                  <i style={{ background: asked.recent ? "var(--fnc)" : "var(--dim)" }} />
                  <span>{asked.question}</span>
                  <em data-tip={`Asked by ${asked.askers} readers`}>{asked.askers}</em>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {source && results.length > 0 && (
        <section className="ly-pn">
          <h5 className="ly-pnh">
            <span>On the graph</span>
            <Link href={`/graph?node=${encodeURIComponent(source.slug)}`} style={{ color: "var(--fnc)" }}>
              open →
            </Link>
          </h5>
          <ul className="gr-nb">
            <li>
              <Link href={`/graph?node=${encodeURIComponent(source.slug)}`}>
                <i style={{ background: "var(--acc)" }} />
                <span>
                  {linked} of these {linked === 1 ? "is" : "are"} linked
                </span>
                <em>1 hop</em>
              </Link>
            </li>
            <li>
              <Link href={`/graph?node=${encodeURIComponent(source.slug)}`}>
                <i style={{ background: "var(--fnc)" }} />
                <span>
                  {results.length - linked} {results.length - linked === 1 ? "isn't" : "aren't"} linked at all
                </span>
                <em>new</em>
              </Link>
            </li>
          </ul>
        </section>
      )}
    </aside>
  );
}
